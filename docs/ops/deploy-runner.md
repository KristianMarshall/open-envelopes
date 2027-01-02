# Deploying through a self-hosted runner

**Status: in use.** Keep it current when the pipeline changes.

Pushes to `dev` and `master` redeploy the dev and prod stacks in Portainer
(`.github/workflows/deploy.yml`), once the tests have passed on GitHub's own
runners (`tests.yml`). The deploy job runs on a GitHub Actions runner on
TrueNAS (`docker-compose-runner.yml`), not on GitHub's own runners.

## Why

The workflow used to run on GitHub's runners and POST to the stack webhook
through SWAG. On 2026-11-07 the router's banIP allowlist started letting in only
Canadian and US IPv4 addresses. GitHub's runners are Azure machines whose
addresses often fall outside those lists, so the request was dropped and timed
out (`curl: (28) Failed to connect ... port 443`). Allowing GitHub's addresses
would mean thousands of Azure ranges that anyone can rent a VM in. (The limit is
off since 30 Dec 2026. The runner stayed as it is, and deploying from GitHub's own
runners hasn't been tried again.)

The runner on TrueNAS connects out to GitHub and calls the same webhook URL,
`https://portainer.ourhippocampus.ca/api/stacks/webhooks/<uuid>`. From TrueNAS
the request loops back through the router to SWAG, so banIP doesn't apply and
SWAG's Let's Encrypt certificate is checked as usual.

Portainer's own port (`https://192.168.0.30:31015`, HTTPS only) is not used: its
self-signed certificate has a blank issuer and only names `localhost`, so curl
can't verify it, even when given the certificate.

## Setup

Run the `docker` commands in a TrueNAS shell (with `sudo`).

1. **Create the data folder** (`sudo mkdir -p /mnt/AppStorage/github-runner`).
   It holds the runner's registration (`.runner`, `.credentials`, its key), a
   few KB. Without it, every restart or image update would need a new
   one-hour registration token. The container starts as root, gives the folder
   to its `runner` user (UID 1001, GID 121) and then drops to that user, so no
   `chown` is needed.

2. **Get a registration token.** On GitHub: repo Settings > Actions > Runners >
   New self-hosted runner. Copy the value after `--token` in the "Configure"
   commands. It is valid for one hour.

3. **Deploy the stack.** In Portainer, add a stack from
   `docker-compose-runner.yml` and add the environment variable `RUNNER_TOKEN`
   with the token. The runner should show as Idle under Settings > Actions >
   Runners, with the labels `self-hosted` and `truenas`. Then remove
   `RUNNER_TOKEN` from the stack; the registration is kept in
   `/mnt/AppStorage/github-runner`.

4. **Check the runner reaches SWAG:**

   ```bash
   sudo docker exec envelope-budget-runner curl -sS -o /dev/null -w '%{http_code}\n' https://portainer.ourhippocampus.ca/api/system/status
   ```

   - `200`: SWAG treats the runner as a LAN client, so the webhook works even
     without SWAG's public webhook rule (step 6).
   - `403`: SWAG sees a non-LAN address for it. Deploys still work through the
     webhook rule and `DEPLOY_TOKEN`; keep both.

5. **Secrets.** `PORTAINER_WEBHOOK_URL`, `PORTAINER_MASTER_WEBHOOK_URL` and
   `DEPLOY_TOKEN` stay as they were (the SWAG webhook URLs and the token).

6. **Test it.** Actions > Deploy > Run workflow, once on `dev` and once on
   `master`. A re-run of an old failed run uses that commit's workflow (GitHub's
   runners), so it fails again; start a new run instead.

7. **Only if step 4 gave `200`: close the webhook path in SWAG.** Remove the
   `location ~ ^/api/stacks/webhooks/...` block from SWAG's
   `portainer.subdomain.conf`, so all of Portainer is LAN-only, reload nginx
   (`docker exec swag nginx -t`, then `docker exec swag nginx -s reload`), run
   the workflow once more, then delete the `DEPLOY_TOKEN` secret. The workflow
   only sends the token header when the secret is set.

## Notes

- A green Deploy only means that Portainer accepted the webhook, not that the
  site changed: check the version in its sidebar. On 23 Dec 2026 dev's stack
  accepted several and stayed as it was until it was redeployed by hand, since
  it still had the repository's old address. So what a second run on the same
  commit does isn't known; to test a whole deploy, push a new commit.
- If the runner is offline, deploy jobs wait in the queue (up to 24 hours) and
  start when it is back.
- A deploy depends on DNS, the router's NAT loopback and SWAG. If SWAG is down,
  deploys fail with a connect error.
- No Docker socket is mounted: the job only needs `curl`, and the socket would
  give every job root on the host. Jobs that need Docker won't work on this
  runner. The image gives `runner` passwordless `sudo` inside the container,
  so `RUN_AS_ROOT: "false"` keeps jobs off root by default rather than
  isolating them; the container boundary is what protects TrueNAS.
- The repository is public, and a pull request from a fork can bring its own
  workflow that asks for this runner. So pull requests are limited to
  collaborators (Settings > General > Features), and workflows from outside
  contributors should need approval (Settings > Actions > General, "Require
  approval for all external contributors"). Keep both while this runner
  exists. `deploy.yml` itself runs on pushes to `dev` and `master` and on
  manual runs, never on pull requests.
- The image updates the runner software itself; update the image like any other
  app.

# Hosting households at home

**Status: ready for the first household; not yet tried on the real server.** The friends-and-family beta of [monetization.md](../plans/monetization.md) (phase 3).

Each household gets a stack of its own (`budget-<name>`, from
`docker-compose-server.yml`, like dev and prod), with its own database and
user, at `https://<name>.openenvelopes.ca`.

**Kept apart from prod** (decided 2026-12-21), which holds our own budget:

- **Households run the `release` branch.** `master` stays prod's own, and a push
  to `release` redeploys nothing by itself.
- **They have a MariaDB of their own** (`docker-compose-households-db.yml`).
- **Still shared:** the server, SWAG and the internet connection.

## Once

1. **The households' MariaDB:** in Portainer, a Git stack named
   `households-db`, reference `refs/heads/release`, compose path
   `docker-compose-households-db.yml`, with `MARIADB_ROOT_PASSWORD` (a long
   random one, kept in your password manager) and, if 3307 is taken, `DB_PORT`.
   Don't forward the port in the router. Its data is in the stack's
   `mysql_data` volume: removing that volume deletes every household's budget.
2. **Settings:** copy `households/server.env.example` to
   `households/server.env` and fill it in. Git ignores it.
3. **Backups folder:** make the folder you set as `BACKUP_ROOT` on the server.
   Docker makes each household's folder in it, owned by root.
4. **DNS and certificate:** `*.openenvelopes.ca` has to reach the server, and
   SWAG's certificate has to cover it. SWAG gets a wildcard certificate only
   with `VALIDATION=dns` (and a `DNSPLUGIN`): add `*.openenvelopes.ca` to
   `EXTRA_DOMAINS`. With `VALIDATION=http`, add each household's full name
   there instead. Certificates are published, so each name would then be
   public.

## Add a household

1. **Run the script,** on any computer with Docker that reaches the MariaDB:

   ```bash
   scripts/add-household.sh smith 3101
   ```

   The name becomes the web address. The port must be free on the server; the
   script only knows the ports of the households in `households/`. It asks for
   the households' MariaDB root password, writes `households/smith.env` and prints the
   setup link. It never changes a household that exists.

2. **Portainer:** Stacks > Add stack.
   - Name: `budget-smith`
   - Git Repository, with the same repository and sign-in as the prod stack
   - Repository reference: `refs/heads/release`
   - Compose path: `docker-compose-server.yml`
   - Environment variables: Load variables from .env file, `households/smith.env`

   Deploy, and wait until `backend` and `frontend` are healthy.

3. **SWAG:** save this as `nginx/proxy-confs/budget-smith.subdomain.conf` in
   SWAG's config folder, with the household's name, the server's address and
   the port:

   ```nginx
   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name smith.openenvelopes.ca;

       include /config/nginx/ssl.conf;

       client_max_body_size 0;

       location / {
           include /config/nginx/proxy.conf;
           include /config/nginx/resolver.conf;
           set $upstream_app <the server's address>;
           set $upstream_port 3101;
           set $upstream_proto http;
           proxy_pass $upstream_proto://$upstream_app:$upstream_port;
       }
   }
   ```

   Then test it, and reload only if the test passes, since SWAG also serves
   prod:

   ```bash
   docker exec swag nginx -t && docker exec swag nginx -s reload
   ```

4. **Check** that `https://smith.openenvelopes.ca` asks for a setup code. Don't
   register: the first person to do so owns the budget.

5. **Send the setup link.** It stops working once someone registers. They
   invite the rest of the household in Settings > Users. Tell them:
   - you run the server, so you could technically read their budget;
   - it only opens from Canada and the US (the router's allowlist);
   - to set a passphrase in Settings > Backups, so their devices keep copies.

Keep `households/smith.env` private. Portainer has the same values.

## Feedback

Optional: comments from **Send feedback** become issues in the private
repository `open-envelopes-feedback` ([how it works](../code/feedback.md)).
Without this, the button opens the app's public issues instead. Once:

1. **The repository:** make it on GitHub as **Private**, with Issues on.
2. **The GitHub App:** open
   [this link](https://github.com/settings/apps/new?name=open-envelopes-feedback&description=Files%20comments%20sent%20from%20Open%20Envelopes&url=https%3A%2F%2Fopenenvelopes.ca&public=false&webhook_active=false&issues=write),
   which fills in the form (Issues: read and write, no webhook, only this
   account), and choose **Create GitHub App**. If the name is taken, change it.
3. **Install it:** Install App, in the app's side menu, then **Only select
   repositories** and `open-envelopes-feedback`.
4. **The key:** note the **App ID** on the app's General page, then add a key
   under Credentials > **Key pairs**, which downloads it. On that computer:

   ```bash
   base64 -w0 open-envelopes-feedback.*.private-key.pem > feedback-key.txt
   ```

   Copy the line from that file in a text editor: copying it from the terminal
   can lose its end, and sending then fails with `DECODER routines::unsupported`
   in the backend's log.

5. **The settings:** put the App ID in `FEEDBACK_GITHUB_APP_ID` and that
   line in `FEEDBACK_GITHUB_KEY`, in `households/server.env`. Households added
   from then on have both. For a stack that exists, add the two in Portainer and
   redeploy it.
6. **Watch the repository:** choose **Watching** on
   [this page](https://github.com/KristianMarshall/open-envelopes-feedback/subscription), so GitHub tells you about new
   comments, and send one from your test household.

Keep the key like a password: delete both files once it is in
`server.env` and your password manager.

## Update the households

1. Try the version on the dev site.
2. Merge `dev` into `release` and push it.
3. Use Pull and redeploy on your own test household's stack first, then on each
   other `budget-` stack.

## Remove a household

When the last person deletes their account in the app, their budget is already
gone: the site says so, nobody can register, and the backups wait in
`deleted-<time>` in the household's backups folder until the `backup` container
deletes them 30 days later. Leave the stack running until then, or delete that
folder yourself on time, then follow the steps below. To let the household
start over instead, set a new `SETUP_CODE` in the stack and redeploy it.

This deletes their budget, so first have them download a backup (Settings >
Backups), which restores into a self-hosted install.

1. Portainer: remove the stack `budget-smith` and its `status` volume.
2. SWAG: delete its conf and reload.
3. The households' MariaDB, as root, checking the name twice:

   ```sql
   DROP DATABASE budget_smith;
   DROP USER 'budget_smith'@'%';
   ```

   A dash in the household's name is an underscore here.
4. Delete `households/smith.env`, and its backups folder when they no longer
   need it.

# Prebuilt images and a Docker-only install

**Status: shipped** (published from `release` since v2.57.43, from `master` before, tested with a Docker-only install). A setup page in the browser would be its own plan (`docs/status.md`, Ideas).

## Goal

Someone with only Docker (Docker Desktop on Windows or a Mac, no Git, no
Git Bash, no build) installs the budget with one command, and gets the same
setup as the Git flow, Tailscale included. The Git flow (`git clone`,
`./scripts/setup.sh`) keeps working and builds from the source.

## Decisions (27 Nov 2026)

1. **Both flows, one copy of the scripts.** The scripts ship in a small
   setup image; the Docker-only install runs them with one `docker run`.
   No PowerShell copy (two scripts to keep in step, and Windows blocks
   downloaded scripts by default).
2. **A setup page in the browser** (no terminal at all) is the next step, in
   its own plan: the backend would make its own secrets and talk to
   Tailscale itself, which is security-sensitive and a few days of work.
3. **Images are published from `release`**, which the hosted households run
   too (28 Dec 2026; from `master` before, now only prod), as `latest` and the
   app's version, and by hand from the Actions tab (to try a branch).

## Design

- **Workflow** (`.github/workflows/images.yml`): on GitHub's own runners
  (GHCR is on the internet, unlike Portainer's webhook, which the runner at
  home calls), builds
  `ghcr.io/<owner>/envelope-budget-backend`, `-frontend` and `-setup` for
  `linux/amd64` and `linux/arm64` (QEMU; the backend has no native modules),
  tagged `latest` and the version in `eb-frontend/package.json`. No MUI
  license key, so the prebuilt app shows MUI's watermark; anyone with a key
  builds their own. The Dockerfiles don't change (prod's Portainer builds
  them as before).
- **Compose** (`docker-compose-localDb.yml`): `backend` and `frontend` get an
  `image:` beside `build:`. The Git flow's `up --build` builds and tags them;
  the Docker-only flow pulls them and starts with `--no-build` (Compose then
  doesn't need the source folders; checked).
- **`scripts/start.sh`** (new, used by `setup.sh` and `tailscale.sh`): starts
  or updates the stack; builds in a Git checkout (an `eb-backend` folder),
  else pulls the images.
- **`setup.sh` now starts the budget itself** in both flows (one command less
  for everyone), then prints the address and the setup code. With an existing
  `.env` it leaves it alone and starts the stack, which is how an install is
  updated.
- **Setup image** (`setup/Dockerfile`, `setup/entrypoint.sh`): `docker:cli`
  (the Docker CLI and Compose) plus bash and openssl. The entrypoint copies
  the compose file, `.env.example` and the scripts into the mounted folder
  (`/budget`), runs `scripts/setup.sh` there, and gives the files back to the
  folder's owner (on Linux they would be root's). The host's Docker does the
  work through its socket.
- **Project name:** `.env.example` sets `COMPOSE_PROJECT_NAME=envelope-budget`,
  so a Docker-only install (whose folder is `/budget` inside the setup
  container) and a Compose command typed on the host agree. Only new `.env`
  files get it; an existing install keeps its folder-named project (renaming
  it would start over with new, empty volumes).
- **The command** (PowerShell, Terminal or bash, in an empty folder):

  ```bash
  docker run --rm -it -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/budget" ghcr.io/kristianmarshall/envelope-budget-setup
  ```

  The same command updates it later.

## Before merging

- The workflow also runs on a push to this session's branch, to try the
  first publish before `master`. Remove that branch from its `on.push`.

## What only the user can do or check

- Make the three GHCR packages public once (GitHub: the package's settings,
  "Change visibility"), after the first workflow run.
- Run the command on Windows (PowerShell) and on a Mac.

## Effort

About a day, in one commit plus the README.

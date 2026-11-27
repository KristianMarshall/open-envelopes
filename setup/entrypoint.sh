#!/usr/bin/env bash
# The setup image's entry (setup/Dockerfile): copies the compose file,
# .env.example and the scripts into the install's folder (mounted at /budget),
# then runs scripts/setup.sh there, as the Git flow does from a checkout. The
# command can end with a step instead: tailscale (scripts/tailscale.sh),
# restore [file] (scripts/restore.sh), autoupdate (turns automatic updates
# on), or update <version> (scripts/update.sh; the updater service runs it
# in a one-off container). With no eb-backend folder, scripts/start.sh pulls
# the prebuilt images.
set -euo pipefail

if [ ! -S /var/run/docker.sock ]; then
  echo "This needs Docker's socket. Run it as the README shows:" >&2
  echo '  docker run --rm -it -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/budget" ghcr.io/kristianmarshall/envelope-budget-setup' >&2
  exit 1
fi

cd /budget
# The folder's path on the host. Compose needs it for the backups folder:
# here "." is /budget, which the host's Docker doesn't know. setup.sh saves
# it in .env; Compose also reads it from here
BUDGET_DIR=$(docker inspect "$HOSTNAME" --format '{{range .Mounts}}{{if eq .Destination "/budget"}}{{.Source}}{{end}}{{end}}' 2>/dev/null || true)
export BUDGET_DIR
# The newest compose file and scripts each time, so running it again updates
# them too; settings stay in .env, which setup.sh never overwrites
cp /opt/envelope-budget/docker-compose-localDb.yml /opt/envelope-budget/.env.example .
mkdir -p scripts
cp /opt/envelope-budget/scripts/*.sh scripts/

# Files made here belong to root; give them to the folder's owner (on Linux;
# Windows and Mac folders don't keep owners)
owner=$(stat -c %u:%g .)
trap 'chown -R "$owner" docker-compose-localDb.yml .env.example .env scripts 2>/dev/null || true; chown "$owner" backups 2>/dev/null || true' EXIT

case "${1:-setup}" in
  setup) ./scripts/setup.sh ;;
  tailscale) ./scripts/tailscale.sh ;;
  restore) shift; ./scripts/restore.sh "$@" ;;
  autoupdate) AUTO_UPDATE_ANSWER=yes ./scripts/setup.sh ;;
  update) shift; ./scripts/update.sh "$@" ;;
  *) echo "Unknown step \"$1\": leave it out, or use tailscale, restore or autoupdate." >&2; exit 1 ;;
esac

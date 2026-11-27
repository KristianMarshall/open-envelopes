#!/usr/bin/env bash
# The setup image's entry (setup/Dockerfile): copies the compose file,
# .env.example and the scripts into the install's folder (mounted at /budget),
# then runs scripts/setup.sh there, as the Git flow does from a checkout, or
# scripts/tailscale.sh when the command ends with "tailscale". With no
# eb-backend folder, scripts/start.sh pulls the prebuilt images.
set -euo pipefail

if [ ! -S /var/run/docker.sock ]; then
  echo "This needs Docker's socket. Run it as the README shows:" >&2
  echo '  docker run --rm -it -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/budget" ghcr.io/kristianmarshall/envelope-budget-setup' >&2
  exit 1
fi

cd /budget
# The newest compose file and scripts each time, so running it again updates
# them too; settings stay in .env, which setup.sh never overwrites
cp /opt/envelope-budget/docker-compose-localDb.yml /opt/envelope-budget/.env.example .
mkdir -p scripts
cp /opt/envelope-budget/scripts/*.sh scripts/

# Files made here belong to root; give them to the folder's owner (on Linux;
# Windows and Mac folders don't keep owners)
owner=$(stat -c %u:%g .)
trap 'chown -R "$owner" docker-compose-localDb.yml .env.example .env scripts 2>/dev/null || true' EXIT

case "${1:-setup}" in
  setup) ./scripts/setup.sh ;;
  tailscale) ./scripts/tailscale.sh ;;
  *) echo "Unknown step \"$1\": leave it out, or use tailscale." >&2; exit 1 ;;
esac

#!/usr/bin/env bash
# Updates a prebuilt install, and goes back if the new version doesn't start
# (docs/plans/backups-and-auto-updates.md):
#
#   update.sh latest       the newest published version (start.sh, when the
#                          budget is running: running the setup again)
#   update.sh <version>    that version (the updater, at night)
#
# 1. Keeps the running images under the tag "previous", then downloads the
#    new ones while the budget keeps running.
# 2. Stops the backend and makes a backup (before-<version>); no backup, no
#    update.
# 3. Sets APP_VERSION in .env and starts the new version; the backend
#    updates the data as it starts.
# 4. Waits for the app's health checks (docs/features/health-checks.md): the
#    backend's may take up to 10 minutes while it updates the data.
# 5. If it doesn't: puts the previous images and the backup back, records
#    the version in failed-versions (the updater skips it), and checks again.
#
# The result goes to update.json in the status volume (through the backup
# service, which has it), for Settings > Display, and everything it prints
# to update.log in the budget's folder.
set -euo pipefail
cd "$(dirname "$0")/.."
# set_env
source scripts/env.sh

compose=(docker compose -f docker-compose-localDb.yml)
REGISTRY=ghcr.io/kristianmarshall/envelope-budget
# The services that run our own images (the updater updates itself through
# the one-off container that runs this)
OURS=(backend frontend backup)
# How long the frontend may take to turn healthy once Compose has started
# it (a test sets it lower); the backend's own 10 minutes are its health
# check's start period in the compose file
CHECK_SECONDS=${UPDATE_CHECK_SECONDS:-600}

target=${1:-}
[[ $target == latest || $target =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] \
  || { echo "Usage: update.sh latest | <version, e.g. 2.29.0>" >&2; exit 1; }

# Everything it prints also goes to update.log (the last 500 lines are kept)
touch update.log
tail -n 500 update.log > update.log.tmp && mv update.log.tmp update.log
exec > >(tee -a update.log) 2>&1
echo
echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) update to $target"

now_utc() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# The image of a service's running container, or nothing
running_image() {
  local id
  id=$("${compose[@]}" ps -q "$1" 2>/dev/null | head -n 1)
  [ -n "$id" ] && docker inspect --format '{{.Image}}' "$id" 2>/dev/null || true
}

# The version an image was published as, or nothing (older images have no
# label)
image_version() {
  docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$1" 2>/dev/null || true
}

# Writes a file in the status volume through the backup service: status_file <name> <content>
status_file() {
  printf '%s\n' "$2" | "${compose[@]}" exec -T backup sh -c "cat > /status/.$1.tmp && mv /status/.$1.tmp /status/$1" \
    || echo "(Couldn't write $1 for Settings.)"
}

record() { # record <result> <message>
  status_file update.json "{\"time\":\"$(now_utc)\",\"from\":\"$from\",\"to\":\"$target\",\"result\":\"$1\",\"message\":\"$2\"}"
}

# Starts the budget and is true once it works. Compose starts the frontend
# only once the backend's health check passes (the backend listens only
# after it has updated the data), and --wait waits for the frontend's own
# and the database's. Only those are waited for: Tailscale is unhealthy
# while it's signed out, which an update can't fix. Then the rest start
# (Tailscale, the updater).
app_starts() {
  "${compose[@]}" up -d --no-build --wait --wait-timeout "$CHECK_SECONDS" frontend \
    && "${compose[@]}" up -d --no-build
}

# 1. The running images, kept as "previous"
from_image=$(running_image backend)
[ -n "$from_image" ] || { echo "The budget isn't running; start it with scripts/start.sh." >&2; exit 1; }
from=$(image_version "$from_image")
declare -A previous=()
for service in "${OURS[@]}"; do
  previous[$service]=$(running_image "$service")
  [ -n "${previous[$service]}" ] && docker tag "${previous[$service]}" "$REGISTRY-$service:previous"
done

echo "Downloading ${target/latest/the newest version}..."
APP_VERSION=$target "${compose[@]}" pull --quiet
if [ "$target" = latest ]; then
  version=$(image_version "$REGISTRY-backend:latest")
  # Pinned from now on, so going back means pinning the old one; the
  # downloaded images get the version's tag here, so nothing downloads twice
  if [ -n "$version" ]; then
    for image in "${OURS[@]}" setup; do
      docker tag "$REGISTRY-$image:latest" "$REGISTRY-$image:$version" 2>/dev/null || true
    done
    target=$version
  fi
fi

changed=""
for service in "${OURS[@]}"; do
  new=$(docker image inspect --format '{{.Id}}' "$REGISTRY-$service:$target" 2>/dev/null || true)
  [ "$new" != "${previous[$service]}" ] && changed=yes
done
if [ -z "$changed" ]; then
  echo "Already up to date (${from:-$target})."
  set_env APP_VERSION "$target"
  # Settings changed in .env (a service turned on) still apply; Compose only
  # restarts what changed
  "${compose[@]}" up -d --no-build
  exit 0
fi
echo "Updating from ${from:-the installed version} to $target."

# 2. A backup, with the backend stopped so nothing changes during it (an
# install from before backups gets its backup service here)
APP_VERSION=$target "${compose[@]}" up -d --no-build mysql backup
"${compose[@]}" stop backend
if ! backup=$("${compose[@]}" exec -T backup backup.sh now "before-$target" 2>&1); then
  echo "$backup"
  echo "The backup failed, so the budget stays on ${from:-the installed version}."
  "${compose[@]}" start backend
  record needs-help "The update to $target was skipped: the backup before it failed, so nothing changed."
  exit 1
fi
echo "$backup"
backup_file=$(sed -n 's/^Backed up to \([^ ]*\) .*/\1/p' <<<"$backup")

# 3. and 4. The new version: does it start?
set_env APP_VERSION "$target"
echo "Starting the new version (this can take a few minutes)..."
if app_starts; then
  echo "Updated to $target."
  record updated "Updated to $target."
  # The old images aren't needed any more
  for service in "${OURS[@]}"; do
    docker rmi "$REGISTRY-$service:previous" >/dev/null 2>&1 || true
    [ -n "${previous[$service]}" ] && docker rmi "${previous[$service]}" >/dev/null 2>&1 || true
  done
  exit 0
fi

# 5. Back to the previous version and its data
echo "Version $target didn't start. Going back to ${from:-the previous version}."
"${compose[@]}" logs --tail 30 backend || true
back=${from:-previous}
if [ -n "$from" ]; then
  for service in "${OURS[@]}"; do
    docker tag "$REGISTRY-$service:previous" "$REGISTRY-$service:$from" 2>/dev/null || true
  done
fi
set_env APP_VERSION "$back"
"${compose[@]}" stop backend
printf '%s\n' "$target" | "${compose[@]}" exec -T backup sh -c 'cat >> /status/failed-versions' || true
if "${compose[@]}" exec -T backup backup.sh restore "$backup_file" && app_starts; then
  echo "The budget is back on ${from:-the previous version}, with its data from before the update."
  record rolled-back "Version $target didn't start, so the budget went back to ${from:-the previous version}."
  exit 1
fi
echo "Going back didn't work either. Restore the backup by hand: restore $backup_file"
record needs-help "Version $target didn't start, and going back didn't work either. Restore the backup $backup_file (README, Restore a backup)."
exit 1

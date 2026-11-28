#!/usr/bin/env bash
# The updater service (the compose file's profile autoupdate; plan:
# docs/plans/backups-and-auto-updates.md). Every 30 seconds it writes
# updater.json (Settings > Display shows the switch while it's fresh) and
# starts an update when all of these hold:
#
#   - update-settings (written by the app) says autoUpdate=1 and it's between
#     2 and 5 a.m. in the household's time zone, or someone pressed Update now
#     (installNow is the latest version; docs/features/update-now-and-reload.md);
#   - its latest version is newer than the running backend's;
#   - that version isn't in failed-versions (an update that went back).
#
# A pass only reads a file and asks Docker what runs, so it's cheap; the
# short wait is for Update now.
#
# The update runs in a one-off container from the new version's setup image
# (`update <version>`, which runs scripts/update.sh), not here: Compose
# replaces this container during the update, which would stop it halfway.
#
# It has Docker's socket (Docker downloads the images, so it has no network
# of its own) and treats update-settings as untrusted: the app could be
# compromised. Only a true/false, a time zone and two versions are read, each
# checked against a strict pattern, and only our own images are run.
#
#   updater.sh        the loop
#   updater.sh once   one pass (the tests)
set -uo pipefail

STATUS=/status
REGISTRY=ghcr.io/kristianmarshall/envelope-budget
VERSION_PATTERN='^[0-9]+\.[0-9]+\.[0-9]+$'

# This container's Compose project, for finding the budget's containers
project=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$HOSTNAME" 2>/dev/null)

setting() {
  sed -n "s/^$1=//p" "$STATUS/update-settings" 2>/dev/null | head -n 1
}

now_utc() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# The running backend's version (its image's label), or nothing
running_version() {
  local id version
  id=$(docker ps -q --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.service=backend" | head -n 1)
  [ -n "$id" ] || return 0
  version=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$id" 2>/dev/null)
  [[ $version =~ $VERSION_PATTERN ]] && echo "$version"
}

# True when version $1 is higher than $2
newer() {
  local -a a b
  IFS=. read -r -a a <<<"$1"
  IFS=. read -r -a b <<<"$2"
  local i
  for i in 0 1 2; do
    (( 10#${a[i]} > 10#${b[i]} )) && return 0
    (( 10#${a[i]} < 10#${b[i]} )) && return 1
  done
  return 1
}

# The hour (00 to 23) in the household's time zone, or nothing when the
# time zone isn't known yet
local_hour() {
  local zone
  zone=$(setting timeZone)
  [[ $zone =~ ^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$ ]] && [ -f "/usr/share/zoneinfo/$zone" ] || return 0
  TZ=$zone date +%H
}

pass() {
  local running latest hour budget_dir
  running=$(running_version)
  printf '{"time":"%s","running":"%s"}\n' "$(now_utc)" "$running" > "$STATUS/.updater.json.tmp" \
    && mv "$STATUS/.updater.json.tmp" "$STATUS/updater.json"

  latest=$(setting latest)
  [[ $latest =~ $VERSION_PATTERN ]] || return 0
  # Update now, or the night with automatic updates on
  if [ "$(setting installNow)" != "$latest" ]; then
    [ "$(setting autoUpdate)" = 1 ] || return 0
    hour=$(local_hour)
    case "$hour" in 02|03|04) ;; *) return 0 ;; esac
  fi
  # Images from before versions were labelled count as older than any
  if [ -n "$running" ] && ! newer "$latest" "$running"; then return 0; fi
  grep -qx "$latest" "$STATUS/failed-versions" 2>/dev/null && return 0
  # One update at a time, and one try per version while this runs (an
  # unlabelled install looks older than its own version)
  [ -z "$(docker ps -q --filter "name=^$project-update$")" ] || return 0
  [ "$latest" != "${tried:-}" ] || return 0

  # The folder's path on the host, which the update container mounts
  budget_dir=${BUDGET_DIR:-}
  [ -n "$budget_dir" ] || { echo "BUDGET_DIR isn't set; run the setup command again." >&2; return 0; }

  echo "$(now_utc) Updating to $latest (running ${running:-an unlabelled version})."
  tried=$latest
  docker run -d --rm --name "$project-update" \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$budget_dir:/budget" \
    -e COMPOSE_PROJECT_NAME="$project" \
    "$REGISTRY-setup:$latest" update "$latest" >/dev/null \
    || echo "$(now_utc) Couldn't start the update container for $latest." >&2
}

if [ "${1:-}" = once ]; then
  pass
  exit 0
fi

echo "Checking every 30 seconds for an update to install (Update now, or 2 to 5 a.m. in your time zone)."
while true; do
  pass
  sleep 30
done

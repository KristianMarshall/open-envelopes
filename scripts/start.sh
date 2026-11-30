#!/usr/bin/env bash
# Starts the budget, or updates it. In a Git checkout (an eb-backend folder)
# it builds the images from the source (update the source with git pull
# first), after a backup when the budget is running. In a Docker-only
# install it downloads the prebuilt images: a new install starts them, a
# running one updates through scripts/update.sh (a backup first, and back to
# the old version if the new one doesn't start). Run by setup.sh and
# tailscale.sh. Compose starts the frontend only once the backend's health
# check passes (docs/features/health-checks.md), so the address works once this
# finishes.
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f docker-compose-localDb.yml)
# env_value
source scripts/env.sh
didnt_start() {
  local port
  port=$(env_value VITE_APP_PORT)
  port=${port:-3000}
  cat >&2 <<EOF
The budget didn't start: see the error above.
"port is already allocated": another program (an older install?) uses port $port.
  Stop it, or add VITE_APP_PORT=$((port + 1)) to .env and run the setup again.
Otherwise, see what the backend says: ${compose[*]} logs backend
EOF
  exit 1
}

running=$("${compose[@]}" ps -q backend 2>/dev/null || true)

if [ -d eb-backend ]; then
  if [ -n "$running" ]; then
    echo "Backing up before the update..."
    "${compose[@]}" up -d --build mysql backup
    "${compose[@]}" exec -T backup backup.sh now before-build \
      || { echo "The backup failed, so nothing was updated." >&2; exit 1; }
  fi
  echo "Building and starting the budget (the first build takes a few minutes)..."
  "${compose[@]}" up -d --build || didnt_start
elif [ -n "$running" ]; then
  ./scripts/update.sh latest
else
  echo "Downloading and starting the budget..."
  "${compose[@]}" pull
  "${compose[@]}" up -d --no-build || didnt_start
fi

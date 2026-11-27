#!/usr/bin/env bash
# Starts the budget, or updates it. In a Git checkout (an eb-backend folder)
# it builds the images from the source (update the source with git pull
# first), after a backup when the budget is running. In a Docker-only
# install it downloads the prebuilt images: a new install starts them, a
# running one updates through scripts/update.sh (a backup first, and back to
# the old version if the new one doesn't start). Run by setup.sh and
# tailscale.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f docker-compose-localDb.yml)

running=$("${compose[@]}" ps -q backend 2>/dev/null || true)

if [ -d eb-backend ]; then
  if [ -n "$running" ]; then
    echo "Backing up before the update..."
    "${compose[@]}" up -d --build mysql backup
    "${compose[@]}" exec -T backup backup.sh now before-build \
      || { echo "The backup failed, so nothing was updated." >&2; exit 1; }
  fi
  echo "Building and starting the budget (the first build takes a few minutes)..."
  "${compose[@]}" up -d --build
elif [ -n "$running" ]; then
  ./scripts/update.sh latest
else
  echo "Downloading and starting the budget..."
  "${compose[@]}" pull
  "${compose[@]}" up -d --no-build
fi

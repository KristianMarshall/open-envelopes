#!/usr/bin/env bash
# Starts the budget, or updates it. In a Git checkout (an eb-backend folder)
# it builds the images from the source (update the source with git pull
# first); in a Docker-only install it pulls the newest prebuilt images.
# Run by setup.sh and tailscale.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f docker-compose-localDb.yml)

if [ -d eb-backend ]; then
  echo "Building and starting the budget (the first build takes a few minutes)..."
  "${compose[@]}" up -d --build
else
  echo "Downloading and starting the budget..."
  "${compose[@]}" pull
  "${compose[@]}" up -d --no-build
fi

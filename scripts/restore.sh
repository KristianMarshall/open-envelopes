#!/usr/bin/env bash
# Puts a backup back (README.md, "Restore a backup"):
#
#   restore.sh                  lists the backups
#   restore.sh <file> [--yes]   replaces the budget with that backup
#
# <file> is a name in the backups folder (budget-2026-11-27-0302.sql.gz). It
# first backs up the budget as it is now (a before-restore backup), stops the
# backend, replaces the database through the backup service (backup.sh
# restore), and starts the backend again, which brings an older backup's
# data up to its version, waiting until its health check passes. Everyone
# signs in again afterwards (backups leave out sign-ins). The setup image
# runs it for the Docker-only install (`... envelope-budget-setup restore
# <file>`).
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f docker-compose-localDb.yml)

# The database and the backup service, running (the backend may be down)
"${compose[@]}" up -d --no-build mysql backup >/dev/null

if [ -z "${1:-}" ]; then
  echo "Backups, newest first:"
  "${compose[@]}" exec -T backup sh -c 'ls -1r /backups | grep "^budget-.*\.sql\.gz$"' || echo "  (none yet)"
  echo
  echo "Restore one with: restore <file>"
  exit 0
fi

name=${1##*/}
if [ -z "$name" ] || ! "${compose[@]}" exec -T backup test -f "/backups/$name"; then
  echo "There's no backup named $name in the backups folder." >&2
  exit 1
fi

if [ "${2:-}" != "--yes" ]; then
  [ -t 0 ] || { echo "Add --yes to restore without a terminal." >&2; exit 1; }
  echo "This replaces everything in your budget with the backup $name."
  echo "The budget as it is now is backed up first."
  read -r -p "Type yes to go ahead: " answer
  [ "$answer" = "yes" ] || { echo "Nothing changed."; exit 1; }
fi

echo "Backing up the budget as it is now..."
"${compose[@]}" exec -T backup backup.sh now before-restore \
  || echo "That backup failed (a damaged database?); restoring anyway."

"${compose[@]}" stop backend
"${compose[@]}" exec -T backup backup.sh restore "$name"
# Back once its health check passes (docs/features/health-checks.md)
echo "Starting the budget again..."
"${compose[@]}" up -d --no-build --wait --wait-timeout 600 backend frontend \
  || { echo "$name is restored, but the budget didn't start. See: ${compose[*]} logs backend" >&2; exit 1; }

echo
echo "Restored $name. Everyone signs in again."

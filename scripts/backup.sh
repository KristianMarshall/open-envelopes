#!/usr/bin/env bash
# Backups of the budget's database (docs/plans/backups-and-auto-updates.md).
# Runs in the backup image (backup/Dockerfile: MariaDB's image, which has
# mariadb-dump), as the compose files' backup service:
#
#   backup.sh loop            every hour, a backup when the newest is a day old;
#                             every 10 seconds, a restore the app asked for
#   backup.sh now [label]     one backup at once; update.sh uses before-<version>
#   backup.sh restore <file>  replaces the database with a backup (restore.sh)
#
# Backups are /backups/budget-<date>-<time>[-<label>].sql.gz, in the
# household's time zone (the app saves it in /status/update-settings) or UTC.
# Kept: everything from the last 7 days, then the newest of each week for 4
# weeks, then the newest of each month for 12 months, and before-* ones for
# 90 days.
# Each result goes to /status (backup.json, or backup-error.json), which the
# app shows in Settings > Backups.
#
# A restore from the app (docs/features/device-backups.md, phase 3): the backend
# writes /status/restore/incoming.sql.gz, then /status/restore-request.json
# ({ "time": ... }). The loop makes a before-restore backup, loads the file
# (putting the before-restore one back if that fails) and answers in
# /status/restore.json ({ time, request, result: restored | failed, error }),
# which the backend waits for.
#
# When the last person deletes their account (docs/features/account-deletion.md),
# the backend writes /status/deleted-budget.json ({ "time": ... }). The loop
# moves every backup to /backups/deleted-<time>, where the app doesn't look,
# and deletes that folder 30 days later. Until then a file moved back out of it
# can be restored as usual.
#
# The database comes from MYSQL_HOST, MYSQL_PORT, MYSQL_USER and
# MYSQL_DATABASE; the password from MYSQL_PWD, which the MariaDB tools read
# themselves, so it never shows on a command line.
set -euo pipefail
# Backups hold the whole budget: readable by their owner only
umask 077

BACKUPS=/backups
STATUS=/status
DATABASE=${MYSQL_DATABASE:-envelopebudget}
# The client checks the server's certificate by default, and the database's
# own self-signed one fails that (it's in the stack or on the LAN)
connection=(-h "${MYSQL_HOST:-mysql}" -P "${MYSQL_PORT:-3306}" -u "${MYSQL_USER:-root}" --skip-ssl-verify-server-cert)
RESTORE_REQUEST=$STATUS/restore-request.json
RESTORE_FILE=$STATUS/restore/incoming.sql.gz
DELETED_BUDGET=$STATUS/deleted-budget.json
KEEP_DELETED_DAYS=30
# Sign-in cookies, MCP tokens and the OAuth signing key: anyone with a copy
# of a backup could use them, so only these tables' structure is kept. The same
# for the page visits and errors (docs/code/usage.md), which are forgotten after 90 days
# while a backup is kept longer
EMPTY_TABLES=(sessions oauthStore pageVisit appError limitHit)

# The household's time zone, if the app saved a valid one
time_zone() {
  local zone
  zone=$(sed -n 's/^timeZone=//p' "$STATUS/update-settings" 2>/dev/null | head -n 1)
  if [[ $zone =~ ^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$ ]] && [ -f "/usr/share/zoneinfo/$zone" ]; then
    echo "$zone"
  else
    echo UTC
  fi
}

# Writes a status file for the app, through a temporary name
write_status() {
  [ -d "$STATUS" ] || return 0
  printf '%s\n' "$2" > "$STATUS/.$1.tmp" && mv "$STATUS/.$1.tmp" "$STATUS/$1"
}

now_utc() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# One line of plain text, safe inside a JSON string
json_text() { { grep -v '^WARNING' || true; } | tr '\n\r\t' '   ' | tr -d '"\\' | tr -cd '[:print:]' | cut -c1-300; }

sql() { mariadb "${connection[@]}" -N -e "$1" "$DATABASE"; }

# True once the backend has created the database and its tables
database_ready() {
  [ "$(sql "SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = DATABASE() AND table_name = 'schemaVersion'" 2>/dev/null)" = 1 ]
}

# The files to keep, newest first: echoes the names of the ones to delete
expired() {
  local today file name day age week month
  local -A weeks=() months=()
  today=$(date +%s)
  for file in $(ls -1 "$BACKUPS" | grep -E '^budget-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{4}(-[A-Za-z0-9.]+)*\.sql\.gz$' | sort -r); do
    day=${file:7:10}
    age=$(( (today - $(date -d "$day" +%s)) / 86400 ))
    week=$(date -d "$day" +%G-%V)
    month=${day:0:7}
    if [[ $file == *-before-* ]]; then
      (( age <= 90 )) || echo "$file"
      continue
    fi
    # The newest file of a week or month stands for it; the others go
    # once they're older than a week
    if (( age < 7 )) \
      || { (( age < 35 )) && [ -z "${weeks[$week]:-}" ]; } \
      || { (( age < 400 )) && [ -z "${months[$month]:-}" ]; }; then
      weeks[$week]=1
      months[$month]=1
    else
      echo "$file"
    fi
  done
}

# Makes one backup: backup_now [label]; its name is left in LAST_BACKUP
LAST_BACKUP=
backup_now() {
  local label=${1:-} name tmp error kept owner table
  export TZ
  TZ=$(time_zone)
  name="budget-$(date +%Y-%m-%d-%H%M)${label:+-$label}.sql.gz"
  tmp="$BACKUPS/.$name.partial"
  local -a ignore=() empty=()
  for table in "${EMPTY_TABLES[@]}"; do
    ignore+=("--ignore-table=$DATABASE.$table")
    [ "$(sql "SHOW TABLES LIKE '$table'" 2>/dev/null)" = "$table" ] && empty+=("$table")
  done
  if error=$( { {
        mariadb-dump "${connection[@]}" --single-transaction --routines --triggers "${ignore[@]}" "$DATABASE" \
          && { [ ${#empty[@]} -eq 0 ] || mariadb-dump "${connection[@]}" --no-data "$DATABASE" "${empty[@]}"; }
      } | gzip > "$tmp"; } 2>&1 ); then
    mv "$tmp" "$BACKUPS/$name"
    LAST_BACKUP=$name
    # Files made here belong to root; give them to the folder's owner
    owner=$(stat -c %u:%g "$BACKUPS")
    chown "$owner" "$BACKUPS/$name" 2>/dev/null || true
    for file in $(expired); do rm -f "$BACKUPS/$file"; done
    kept=$(ls -1 "$BACKUPS" | grep -c '^budget-.*\.sql\.gz$' || true)
    write_status backup.json "{\"time\":\"$(now_utc)\",\"file\":\"$name\",\"kept\":$kept}"
    rm -f "$STATUS/backup-error.json"
    echo "Backed up to $name ($kept kept)."
  else
    rm -f "$tmp"
    error=$(printf '%s' "${error:-mariadb-dump failed}" | json_text)
    write_status backup-error.json "{\"time\":\"$(now_utc)\",\"error\":\"$error\"}"
    echo "The backup failed: $error" >&2
    return 1
  fi
}

# Replaces the database with a .sql.gz file: load_dump <path>
# A dump names the database user that made each view and procedure (DEFINER).
# Another install has another user, and loading or using them then fails, so
# the names are dropped and they belong to the user loading them. Rows are
# never touched: a dump writes a line break inside a value as \n, so no row
# starts a line this way.
load_dump() {
  mariadb "${connection[@]}" -e "DROP DATABASE IF EXISTS \`$DATABASE\`; CREATE DATABASE \`$DATABASE\`" \
    && gunzip -c "$1" \
      | LC_ALL=C sed -E 's/^(\/\*!50013 |CREATE )DEFINER=`[^`]*`@`[^`]*` /\1/' \
      | mariadb "${connection[@]}" "$DATABASE"
}

# Replaces the database with a backup: restore <file in /backups>
restore() {
  local file=${1##*/}
  [ -f "$BACKUPS/$file" ] || { echo "No backup named $file in the backups folder." >&2; exit 1; }
  gzip -t "$BACKUPS/$file" || { echo "$file is damaged (gzip -t failed)." >&2; exit 1; }
  echo "Restoring $file..."
  load_dump "$BACKUPS/$file"
  echo "Restored."
}

# Answers the app's restore request: restore_answer <request time> <result> [error]
restore_answer() {
  local error
  error=$(printf '%s' "${3:-}" | json_text)
  write_status restore.json "{\"time\":\"$(now_utc)\",\"request\":\"$1\",\"result\":\"$2\",\"error\":\"$error\"}"
  rm -f "$RESTORE_REQUEST" "$RESTORE_FILE"
  echo "Restore from the app: $2${3:+ ($3)}"
}

# The restore the app asked for (restore-request.json beside the file)
restore_request() {
  local request error
  request=$(sed -n 's/.*"time" *: *"\([0-9TZ:.-]*\)".*/\1/p' "$RESTORE_REQUEST" | head -n 1)
  if ! [[ $request =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$ ]]; then
    rm -f "$RESTORE_REQUEST" "$RESTORE_FILE"
    return
  fi
  if ! gzip -t "$RESTORE_FILE" 2>/dev/null; then
    restore_answer "$request" failed "The file to restore is missing or damaged."
    return
  fi
  echo "Restoring a backup the app sent; backing up the budget as it is now first."
  if ! backup_now before-restore; then
    restore_answer "$request" failed "The backup of the budget as it is now failed, so nothing was restored."
    return
  fi
  if error=$(load_dump "$RESTORE_FILE" 2>&1); then
    restore_answer "$request" restored
  elif load_dump "$BACKUPS/$LAST_BACKUP" >/dev/null 2>&1; then
    restore_answer "$request" failed "${error:-Loading the backup failed}. The budget is as it was."
  else
    restore_answer "$request" failed "${error:-Loading the backup failed}, and putting the budget back failed too: restore $LAST_BACKUP by hand (README, Restore a backup)."
  fi
}

# Puts a deleted budget's backups away: one folder per deletion, named by its
# time (20261221T201612Z), so asking twice moves what is left into the same one
archive_deleted() {
  local time folder
  time=$(sed -n 's/.*"time" *: *"\([0-9TZ:.-]*\)".*/\1/p' "$DELETED_BUDGET" | head -n 1)
  if [[ $time =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?Z$ ]]; then
    time=${time%%[.Z]*}
    folder="$BACKUPS/deleted-${time//[:-]/}Z"
    mkdir -p "$folder"
    find "$BACKUPS" -maxdepth 1 -type f -name 'budget-*.sql.gz' -exec mv {} "$folder/" \;
    chown "$(stat -c %u:%g "$BACKUPS")" "$folder" 2>/dev/null || true
    echo "The budget was deleted; its backups are in ${folder##*/} for $KEEP_DELETED_DAYS days."
  fi
  rm -f "$DELETED_BUDGET"
}

# Deletes the deleted budgets' backups whose time is up
expire_deleted() {
  local folder time
  for folder in "$BACKUPS"/deleted-*; do
    [[ -d $folder && ${folder##*/} =~ ^deleted-([0-9]{8})T([0-9]{2})([0-9]{2})([0-9]{2})Z$ ]] || continue
    time=$(date -ud "${BASH_REMATCH[1]} ${BASH_REMATCH[2]}:${BASH_REMATCH[3]}:${BASH_REMATCH[4]}" +%s)
    if (( $(date +%s) - time >= KEEP_DELETED_DAYS * 86400 )); then
      rm -rf "$folder"
      echo "Deleted ${folder##*/}, the backups of a budget deleted $KEEP_DELETED_DAYS days ago."
    fi
  done
}

case "${1:-}" in
  loop)
    echo "Backups go to the backups folder; checking every hour, and for restores from the app every 10 seconds."
    next_check=0
    while true; do
      [ -f "$RESTORE_REQUEST" ] && { restore_request || true; }
      [ -f "$DELETED_BUDGET" ] && { archive_deleted || true; }
      if (( $(date +%s) >= next_check )); then
        expire_deleted || true
        if database_ready; then
          # A backup when none of the last 24 hours exists
          if [ -z "$(find "$BACKUPS" -maxdepth 1 -name 'budget-*.sql.gz' -mmin -1440 | head -n 1)" ]; then
            backup_now || true
          fi
          next_check=$(( $(date +%s) + 3600 ))
        else
          next_check=$(( $(date +%s) + 60 ))
        fi
      fi
      sleep 10
    done
    ;;
  now)
    label=${2:-}
    [[ -z $label || $label =~ ^[A-Za-z0-9.-]{1,40}$ ]] || { echo "A label is letters, digits, dots and dashes." >&2; exit 1; }
    backup_now "$label"
    ;;
  restore)
    [ -n "${2:-}" ] || { echo "Which backup? backup.sh restore <file>" >&2; exit 1; }
    restore "$2"
    ;;
  *)
    echo "Usage: backup.sh loop | now [label] | restore <file>" >&2
    exit 1
    ;;
esac

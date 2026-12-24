#!/usr/bin/env bash
# Adds a household to the home server (docs/ops/hosting-households.md):
#
#   scripts/add-household.sh <name> <port>     e.g. add-household.sh smith 3101
#
# Makes its own database and user on the households' MariaDB, writes the variables
# for its Portainer stack (docker-compose-server.yml) to households/<name>.env,
# and prints its setup link. It starts nothing: the stack and the subdomain are
# made by hand. Run it anywhere with Docker that reaches the MariaDB; the
# server's settings come from households/server.env.
set -euo pipefail
cd "$(dirname "$0")/.."
# setup_code
source scripts/env.sh

fail() { echo "$1" >&2; exit 1; }

[ $# -eq 2 ] || fail "Usage: scripts/add-household.sh <name> <port>"
name=$1
port=$2
# Part of the web address, the stack's name and the database's name
[[ $name =~ ^[a-z]([a-z0-9-]{0,28}[a-z0-9])?$ ]] \
  || fail "The name is up to 30 small letters, digits and dashes, starting with a letter."
[[ $port =~ ^[1-9][0-9]{3,4}$ ]] && [ "$port" -ge 1024 ] && [ "$port" -le 65535 ] \
  || fail "The port is a number from 1024 to 65535."
command -v docker >/dev/null || fail "Docker is needed to reach the database."
command -v openssl >/dev/null || fail "openssl is needed to make the secrets."

[ -f households/server.env ] \
  || fail "Copy households/server.env.example to households/server.env and fill it in first."
source households/server.env
for setting in MYSQL_HOST MYSQL_PORT MYSQL_ADMIN_USER DOMAIN BACKUP_ROOT; do
  [ -n "${!setting:-}" ] || fail "$setting is empty in households/server.env."
done

env_file=households/$name.env
[ ! -e "$env_file" ] || fail "$env_file already exists: this household was added before."
if other=$(grep -lx "FRONTEND_PORT=$port" households/*.env); then
  fail "Port $port is taken by $other."
fi

# The database and its user have the same name
database=budget_${name//-/_}
password=$(openssl rand -hex 24)
code=$(setup_code)
address=https://$name.$DOMAIN

read -r -s -p "MariaDB password of $MYSQL_ADMIN_USER at $MYSQL_HOST: " MYSQL_PWD
echo
# Read by the client itself, so it isn't on a command line
export MYSQL_PWD

# Runs the SQL on stdin as the admin, with the client in the database's image
# (its own self-signed certificate fails the client's check, as in backup.sh)
sql() {
  docker run --rm -i -e MYSQL_PWD mariadb:12.0.2 mariadb -N \
    -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_ADMIN_USER" --skip-ssl-verify-server-cert
}

found=$(sql <<SQL
SELECT CONCAT('database ', schema_name) FROM information_schema.schemata WHERE schema_name = '$database'
UNION ALL SELECT CONCAT('user ', user, '@', host) FROM mysql.user WHERE user = '$database';
SQL
) || fail "Couldn't look in the database; nothing was made."
[ -z "$found" ] || fail "Already on the MariaDB, so nothing was made: $found"

# Written before the database is made, so its password can't be lost
(
  umask 077
  cat > "$env_file" <<ENV
NODE_ENV=production
CORS_ORIGIN=$address
PUBLIC_URL=$address
FRONTEND_PORT=$port
BACKEND_PORT=3003
TRUST_PROXY_HOPS=2
MYSQL_HOST=$MYSQL_HOST
MYSQL_PORT=$MYSQL_PORT
MYSQL_USER=$database
MYSQL_PASSWORD=$password
MYSQL_DATABASE=$database
SESSION_SECRET=$(openssl rand -hex 32)
SETUP_CODE=$code
ASSISTANT_SECRET_KEY=$(openssl rand -base64 32)
BACKUP_DIR=$BACKUP_ROOT/$name
VITE_MUI_LICENSE_KEY=${VITE_MUI_LICENSE_KEY:-}
FEEDBACK_GITHUB_APP_ID=${FEEDBACK_GITHUB_APP_ID:-}
FEEDBACK_GITHUB_KEY=${FEEDBACK_GITHUB_KEY:-}
ENV
)

# Every right on its own database only: a restore drops and recreates it. An
# underscore in GRANT matches any character unless escaped.
if ! sql <<SQL
CREATE USER '$database'@'%' IDENTIFIED BY '$password';
GRANT ALL PRIVILEGES ON \`${database//_/\\_}\`.* TO '$database'@'%';
CREATE DATABASE \`$database\`;
SQL
then
  rm -f "$env_file"
  fail "Making the database failed. Before trying again, check whether the user or database $database was left behind, and drop it."
fi

cat <<DONE

Added $name: the database and user $database, and $env_file.

Now by hand (docs/ops/hosting-households.md):
  1. Portainer: a stack named budget-$name, with the variables in $env_file
  2. SWAG: $name.$DOMAIN to port $port of the server
  3. When the address opens, send them their setup link:

     $address/#setup=$code
DONE

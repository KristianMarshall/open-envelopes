#!/usr/bin/env bash
# Installs or updates the budget (README.md, "Quick start"): creates .env for
# docker-compose-localDb.yml from .env.example with random secrets, then starts
# the budget (scripts/start.sh). On a new install it offers Tailscale and hands
# over to scripts/tailscale.sh (README.md, "Open it from anywhere"). Never
# overwrites an existing .env, so running it again updates the install. The
# setup image (setup/) runs it for the Docker-only install.
set -euo pipefail
cd "$(dirname "$0")/.."
# set_env, env_value, add_profile
source scripts/env.sh

# Whether a port on this machine is taken: Docker publishes it for a moment
# with the database's image (which the install downloads anyway), so it fails
# as Compose would, whether Docker or another program has it. Another error
# (no download) counts as free; the start then says what went wrong.
port_taken() {
  local image out
  image=$(sed -n 's/^ *image: \(mariadb:.*\)$/\1/p' docker-compose-localDb.yml)
  out=$(docker run --rm --quiet -p "$1:80" --entrypoint true "$image" 2>&1) && return 1
  grep -qiE 'allocated|in use|not available' <<<"$out"
}

# 12 characters without look-alikes (no 0/O, 1/I/L), in groups of four:
# about 60 bits, e.g. K7QM-3XPD-9TWA
setup_code() {
  local code
  # 128 random base64 characters, about 60 of them in the alphabet
  code=$(openssl rand -base64 96 | LC_ALL=C tr -dc 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' | head -c 12)
  echo "${code:0:4}-${code:4:4}-${code:8:4}"
}

if [ -e .env ]; then
  echo ".env already exists; leaving it as it is."
else
  command -v openssl >/dev/null || { echo "openssl is needed to make the secrets." >&2; exit 1; }
  sed -e "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" \
      -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)|" \
      -e "s|^ASSISTANT_SECRET_KEY=.*|ASSISTANT_SECRET_KEY=$(openssl rand -base64 32)|" \
      -e "s|^SETUP_CODE=.*|SETUP_CODE=$(setup_code)|" \
      .env.example > .env
  chmod 600 .env
  echo "Created .env with new secrets."
  new_install=yes

  # Checked only here, never at a later start or update, so a clash can't
  # quietly start a second install on another port
  port=$(env_value VITE_APP_PORT)
  echo "Checking that port $port is free..."
  if port_taken "$port"; then
    free=$((port + 1))
    while [ "$free" -lt $((port + 20)) ] && port_taken "$free"; do free=$((free + 1)); done
    echo "Port $port is in use by another program (another install?)."
    answer=
    while [ -t 0 ]; do
      read -r -p "Port for the budget [$free]: " answer
      answer=${answer:-$free}
      [[ $answer =~ ^[0-9]+$ ]] && [ "$answer" -ge 1024 ] && [ "$answer" -le 65535 ] && break
      echo "A number from 1024 to 65535, please."
    done
    set_env VITE_APP_PORT "${answer:-$free}"
  fi
fi

# The folder's path on the host, from the setup image (setup/entrypoint.sh),
# for Compose commands typed on the host
if [ -n "${BUDGET_DIR:-}" ]; then set_env BUDGET_DIR "$BUDGET_DIR"; fi
# Made here, so it belongs to you, not to Docker (root)
mkdir -p backups

# Automatic updates, asked once in a Docker-only install (a Git checkout
# updates with git pull). AUTO_UPDATE_ANSWER=yes is the setup image's
# autoupdate step, which also turns them on after a no
if [ ! -d eb-backend ] && { [ -z "$(env_value AUTO_UPDATE)" ] || [ "${AUTO_UPDATE_ANSWER:-}" = yes ]; }; then
  answer=${AUTO_UPDATE_ANSWER:-}
  if [ -z "$answer" ] && [ -t 0 ]; then
    echo
    echo "New versions can install themselves at night (2 to 5 a.m.), with a backup"
    echo "first, going back by themselves if one doesn't start. You can change this"
    echo "later in Settings > Display."
    read -r -p "Install updates automatically? [Y/n] " answer
  fi
  if [[ $answer =~ ^[Nn] ]]; then
    set_env AUTO_UPDATE 0
  else
    set_env AUTO_UPDATE 1
    add_profile autoupdate
  fi
fi

if [ -n "${new_install:-}" ] && [ -t 0 ]; then
  echo
  echo "Your budget can have a free web address that works on your phone from"
  echo "anywhere, through Tailscale (you sign in or make an account with a link)."
  read -r -p "Set that up now? [y/N] " answer
  [[ $answer =~ ^[Yy] ]] && exec ./scripts/tailscale.sh
fi

# A Tailscale setup that stopped before it had the address (a failed
# download, a closed terminal) carries on where it was
if [[ ,$(env_value COMPOSE_PROFILES), == *,tailscale,* ]] && [ -z "$(env_value CORS_ORIGIN)" ]; then
  echo "Carrying on with the Tailscale setup."
  exec ./scripts/tailscale.sh
fi

echo
./scripts/start.sh

address=$(env_value CORS_ORIGIN)
code=$(env_value SETUP_CODE)
echo
port=$(env_value VITE_APP_PORT)
echo "Your budget is at ${address:-http://localhost:${port:-3000}}"
echo "Register there with a passkey, unless you already have."
[ -n "$code" ] && echo "Registering asks for the setup code: $code (it's in .env as SETUP_CODE)."
true

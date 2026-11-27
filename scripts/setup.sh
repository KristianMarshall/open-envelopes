#!/usr/bin/env bash
# Creates .env for docker-compose-localDb.yml from .env.example, with random
# secrets (README.md, "Quick start"), and on request sets it up to be opened
# from anywhere with Tailscale Funnel (README.md, "Open it from anywhere").
# Never overwrites an existing .env.
set -euo pipefail
cd "$(dirname "$0")/.."

# 12 characters without look-alikes (no 0/O, 1/I/L), in groups of four:
# about 60 bits, e.g. K7QM-3XPD-9TWA
setup_code() {
  local code
  # 128 random base64 characters, about 60 of them in the alphabet
  code=$(openssl rand -base64 96 | LC_ALL=C tr -dc 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' | head -c 12)
  echo "${code:0:4}-${code:4:4}-${code:8:4}"
}

# Asks for the auth key and the tailnet's name and adds the Tailscale
# settings to .env. The app's address is https://budget.<tailnet>.
ask_tailscale() {
  local key tailnet
  echo
  echo "You need a free Tailscale account (https://login.tailscale.com/start)."
  echo "In its admin console, Settings > Keys > Generate auth key makes the key,"
  echo "and the DNS page shows your tailnet's name (like tail1234.ts.net)."
  while true; do
    read -r -s -p "Auth key (tskey-auth-..., not shown as you type or paste): " key
    echo
    [[ $key == tskey-* ]] && break
    echo "That doesn't look like an auth key; it starts with tskey-."
  done
  while true; do
    read -r -p "Tailnet name: " tailnet
    # Takes a pasted address too: https://budget.tail1234.ts.net/
    tailnet=${tailnet#*://}
    tailnet=${tailnet%%/*}
    tailnet=${tailnet#budget.}
    tailnet=$(echo "$tailnet" | tr '[:upper:]' '[:lower:]')
    [[ $tailnet =~ ^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$ ]] && break
    echo "That doesn't look like a tailnet name; it ends in .ts.net."
  done
  cat >> .env <<EOF

# --- Set by setup.sh: open the budget from anywhere with Tailscale Funnel ---
COMPOSE_PROFILES=tailscale
TS_AUTHKEY=$key
CORS_ORIGIN=https://budget.$tailnet
PUBLIC_URL=https://budget.$tailnet
TRUST_PROXY_HOPS=2
EOF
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
  if [ -t 0 ]; then
    read -r -p "Open your budget from anywhere with Tailscale (free)? [y/N] " answer
    [[ $answer =~ ^[Yy] ]] && ask_tailscale
  fi
fi

address=$(sed -n 's/^CORS_ORIGIN=//p' .env | tail -n 1)
code=$(sed -n 's/^SETUP_CODE=//p' .env)
echo
echo "Next:"
echo "  docker compose -f docker-compose-localDb.yml up -d --build"
echo "then open ${address:-http://localhost:3000} and register with a passkey."
[ -n "$code" ] && echo "Registering asks for the setup code: $code (it's in .env as SETUP_CODE)."
if grep -q '^COMPOSE_PROFILES=.*tailscale' .env; then
  echo
  echo "Then, in Tailscale's admin console, open the machine \"budget\" and choose"
  echo "Disable key expiry, or the address stops working after 180 days."
fi
true

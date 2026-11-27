#!/usr/bin/env bash
# Creates .env for docker-compose-localDb.yml from .env.example, with random
# secrets (README.md, "Quick start"). Never overwrites an existing .env.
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
fi

echo
echo "Next:"
echo "  docker compose -f docker-compose-localDb.yml up -d --build"
echo "then open http://localhost:3000 and register with a passkey."
code=$(sed -n 's/^SETUP_CODE=//p' .env)
[ -n "$code" ] && echo "Registering asks for the setup code: $code (it's in .env as SETUP_CODE)."
true

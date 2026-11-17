#!/usr/bin/env bash
# Creates .env for docker-compose-localDb.yml from .env.example, with random
# secrets (README.md, "Quick start"). Never overwrites an existing .env.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env already exists; leaving it as it is."
else
  command -v openssl >/dev/null || { echo "openssl is needed to make the secrets." >&2; exit 1; }
  sed -e "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" \
      -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)|" \
      -e "s|^ASSISTANT_SECRET_KEY=.*|ASSISTANT_SECRET_KEY=$(openssl rand -base64 32)|" \
      .env.example > .env
  chmod 600 .env
  echo "Created .env with new secrets."
fi

echo
echo "Next:"
echo "  docker compose -f docker-compose-localDb.yml up -d --build"
echo "then open http://localhost:3000 and register with a passkey."

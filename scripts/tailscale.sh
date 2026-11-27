#!/usr/bin/env bash
# Opens the budget from anywhere with Tailscale Funnel (README.md, "Open it
# from anywhere"). setup.sh runs it when you answer yes; run it yourself to add
# Tailscale to an install that has a .env, or again after renaming the tailnet.
#
# It turns the compose file's tailscale service on, starts the stack, shows
# Tailscale's sign-in link, then runs `tailscale funnel`, which shows
# Tailscale's own link to turn on Funnel and HTTPS when the tailnet doesn't
# have them yet. Last, it reads the machine's address and sets it in .env.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -e .env ] || { echo "No .env yet: run ./scripts/setup.sh first." >&2; exit 1; }

compose=(docker compose -f docker-compose-localDb.yml)

# Sets NAME=value in .env, replacing the line if there is one
# (-i.bak works with both GNU and macOS sed)
set_env() {
  if grep -q "^$1=" .env; then
    sed -i.bak "s|^$1=.*|$1=$2|" .env && rm -f .env.bak
  else
    printf '%s=%s\n' "$1" "$2" >> .env
  fi
}

# The machine's state as JSON (one key per line), or nothing while it starts
status_json() {
  "${compose[@]}" exec -T tailscale tailscale status --json --peers=false 2>/dev/null || true
}

# A key's text value from status_json's output: json_value <json> <key>
json_value() {
  sed -n "s/.*\"$2\": *\"\([^\"]*\)\".*/\1/p" <<<"$1" | head -n 1
}

set_env COMPOSE_PROFILES tailscale
# Tailscale's proxy, then the app's nginx
set_env TRUST_PROXY_HOPS 2

./scripts/start.sh

echo
echo "Connecting to Tailscale..."
shown_url=""
for _ in $(seq 1 600); do
  json=$(status_json)
  [ "$(json_value "$json" BackendState)" = "Running" ] && break
  url=$(json_value "$json" AuthURL)
  if [ -n "$url" ] && [ "$url" != "$shown_url" ]; then
    echo
    echo "Open this link and sign in to Tailscale (or make a free account there)"
    echo "to add this computer as \"budget\":"
    echo
    echo "  $url"
    echo
    echo "Waiting for you to sign in..."
    shown_url=$url
  fi
  sleep 2
done
[ "$(json_value "$(status_json)" BackendState)" = "Running" ] || {
  echo "Tailscale didn't connect. Its log:" >&2
  echo "  ${compose[*]} logs tailscale" >&2
  exit 1
}
echo "Connected."

# The name Tailscale gave it: budget-1 when another machine is "budget"
dns_name=$(json_value "$(status_json)" DNSName)
if [ -t 0 ]; then
  echo
  echo "Your budget's address will be https://${dns_name%.}"
  echo "For a friendlier one, rename your tailnet now: in Tailscale's admin console"
  echo "(https://login.tailscale.com/admin/dns), choose Rename tailnet... and pick"
  echo "a name. Later it would change the address, and passkeys only work on the"
  echo "address they were made on."
  read -r -p "Press Enter to continue. " _
fi

echo
echo "Turning on Funnel. If Tailscale shows a link, open it and approve; it turns"
echo "on Funnel and HTTPS for your tailnet."
echo
# -T: it only prints (a terminal for it fails in Git Bash on Windows)
"${compose[@]}" exec -T tailscale tailscale funnel --bg 80

dns_name=$(json_value "$(status_json)" DNSName)
address="https://${dns_name%.}"
machine=${dns_name%%.*}
old_address=$(sed -n 's/^CORS_ORIGIN=//p' .env | tail -n 1)
set_env CORS_ORIGIN "$address"
set_env PUBLIC_URL "$address"
# The backend takes the new address
"${compose[@]}" up -d --no-build

code=$(sed -n 's/^SETUP_CODE=//p' .env)
echo
echo "Your budget is at $address"
echo "Bookmark it on your phone, or add it to the home screen. The first visit"
echo "can take a minute while the certificate is made."
if [ -n "$code" ]; then
  # The page fills the code in from after "#", which never reaches a server
  link="$address/#setup=$code"
  echo
  echo "To register (once), open this on this computer or your phone; the setup"
  echo "code ($code, also in .env as SETUP_CODE) is filled in for you:"
  echo
  echo "  $link"
  # In the setup image; on your own machine only if qrencode is installed
  if command -v qrencode >/dev/null; then
    echo
    echo "Or scan this with your phone's camera:"
    echo
    qrencode -t ANSIUTF8 -m 2 "$link"
  fi
fi
if [ -n "$old_address" ] && [ "$old_address" != "$address" ]; then
  echo
  echo "The address changed from $old_address. Passkeys made there don't work here."
fi
if [ "$machine" != "budget" ]; then
  echo
  echo "Tailscale named it \"$machine\" because another machine is called \"budget\"."
  echo "For the plain name, remove the old one in the admin console's Machines page,"
  echo "rename this one to budget (Edit machine name), then run the setup command again"
  echo "with tailscale at the end (./scripts/tailscale.sh from a Git checkout). Do it"
  echo "before registering: passkeys belong to the address."
fi
echo
echo "Last step: in Tailscale's admin console (https://login.tailscale.com/admin/machines),"
echo "open \"$machine\", and in its menu choose Disable key expiry. Otherwise the"
echo "address stops working after 180 days."

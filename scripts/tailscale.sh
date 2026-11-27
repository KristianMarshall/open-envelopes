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
# Only on the first sign-in (a sign-in link was shown): on a rerun the
# address may already have passkeys, which a rename would break
if [ -t 0 ] && [ -n "$shown_url" ]; then
  echo
  echo "Your budget's address will be https://${dns_name%.}"
  echo "For a friendlier one, rename your tailnet now: in Tailscale's admin console"
  echo "(https://login.tailscale.com/admin/dns), choose Rename tailnet... and pick"
  echo "a name. Later it would change the address, and passkeys only work on the"
  echo "address they were made on."
  read -r -p "Press Enter to continue. " _
fi

echo
echo "Turning on Funnel..."
# -T: it only prints (a terminal for it fails in Git Bash on Windows). Its own
# output is technical, so only its approve link is shown (the whole of it on
# a failure). It waits there until the link is approved.
funnel_log=$(mktemp)
show_approve_link() {
  local line
  while IFS= read -r line; do
    case "$line" in
      *https://login.tailscale.com/*)
        echo "Tailscale needs your OK to make it public. Open this link and approve:"
        echo
        echo "  $(echo "$line" | tr -d '[:space:]')"
        echo
        ;;
    esac
  done
}
if ! "${compose[@]}" exec -T tailscale tailscale funnel --bg 80 2>&1 | tee "$funnel_log" | show_approve_link; then
  cat "$funnel_log" >&2
  rm -f "$funnel_log"
  exit 1
fi
rm -f "$funnel_log"
echo "Funnel is on."

dns_name=$(json_value "$(status_json)" DNSName)
address="https://${dns_name%.}"
machine=${dns_name%%.*}
old_address=$(sed -n 's/^CORS_ORIGIN=//p' .env | tail -n 1)
set_env CORS_ORIGIN "$address"
set_env PUBLIC_URL "$address"
# The backend takes the new address
"${compose[@]}" up -d --no-build

if [ "$machine" != "budget" ]; then
  echo
  echo "Named \"$machine\" because \"budget\" is taken; to change it, see \"Open it from"
  echo "anywhere\" in the README (before you register)."
fi
if [ -n "$old_address" ] && [ "$old_address" != "$address" ]; then
  echo
  echo "The address changed from $old_address. Passkeys made there don't work here."
fi

# Tailscale's status has a KeyExpiry for the machine until expiry is turned
# off, so the script can wait for it (or the user skips with Enter)
key_expires() { grep -q '"KeyExpiry"' <<<"$(status_json)"; }
if key_expires; then
  echo
  echo "One more step on Tailscale's side, so the address keeps working: in the"
  echo "Machines page (https://login.tailscale.com/admin/machines), open \"$machine\","
  echo "and in its ... menu choose Disable key expiry. Otherwise Tailscale signs"
  echo "this computer out after 180 days."
  if [ -t 0 ]; then
    echo
    echo "Waiting for you to do that (press Enter to skip)..."
    while key_expires; do
      if read -r -t 3 _; then break; fi
    done
  fi
  if key_expires; then
    echo
    echo "Key expiry is still on: your address stops working in 180 days unless"
    echo "you turn it off."
  else
    echo "Key expiry is off. Thanks!"
  fi
fi

# Whether anyone has registered yet, asked through the app's own nginx (the
# backend may still be starting after the restart above: then "unknown")
registration="unknown"
for _ in $(seq 1 15); do
  answer=$("${compose[@]}" exec -T frontend wget -qO- http://127.0.0.1/api/register/open 2>/dev/null || true)
  case "$answer" in
    *'"open":true'*) registration="open"; break ;;
    *'"open":false'*) registration="closed"; break ;;
  esac
  sleep 2
done

code=$(sed -n 's/^SETUP_CODE=//p' .env)
echo
if [ "$registration" = "closed" ] || [ -z "$code" ]; then
  echo "Your budget: $address"
else
  # The page fills the code in from after "#", which never reaches a server
  echo "Open this to create your account; it fills in the setup code for you:"
  echo
  echo "  $address/#setup=$code"
fi

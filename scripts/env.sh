# Helpers for .env, sourced by setup.sh, start.sh, tailscale.sh and update.sh
# (run in the install's folder), and by add-household.sh (setup_code only).

# Sets NAME=value in .env, replacing the line if there is one
# (-i.bak works with both GNU and macOS sed)
set_env() {
  if grep -q "^$1=" .env; then
    sed -i.bak "s|^$1=.*|$1=$2|" .env && rm -f .env.bak
  else
    printf '%s=%s\n' "$1" "$2" >> .env
  fi
}

# A value from .env, or nothing
env_value() {
  sed -n "s/^$1=//p" .env | tail -n 1
}

# Adds a Compose profile to COMPOSE_PROFILES (a comma list) unless it's there
add_profile() {
  local profiles
  profiles=$(env_value COMPOSE_PROFILES)
  case ",$profiles," in
    *",$1,"*) ;;
    ,,) set_env COMPOSE_PROFILES "$1" ;;
    *) set_env COMPOSE_PROFILES "$profiles,$1" ;;
  esac
}

# 12 characters without look-alikes (no 0/O, 1/I/L), in groups of four:
# about 60 bits, e.g. K7QM-3XPD-9TWA
setup_code() {
  local code
  # 128 random base64 characters, about 60 of them in the alphabet
  code=$(openssl rand -base64 96 | LC_ALL=C tr -dc 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' | head -c 12)
  echo "${code:0:4}-${code:4:4}-${code:8:4}"
}

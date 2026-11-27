# Helpers for .env, sourced by setup.sh, start.sh, tailscale.sh and update.sh
# (run in the install's folder).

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

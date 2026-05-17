# Source PRIVATE_KEY and L1_TOKEN_* from contracts/.env or repo-root ../.env
_LOAD_ENV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

load_deploy_env() {
  if [[ -f "$_LOAD_ENV_DIR/.env" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$_LOAD_ENV_DIR/.env"
    set +a
  elif [[ -f "$_LOAD_ENV_DIR/../.env" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$_LOAD_ENV_DIR/../.env"
    set +a
  fi
}

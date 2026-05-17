#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=load-env.sh
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"
load_deploy_env
# Rootstock L1: no EIP-1559 — `--legacy` avoids "Failed to get EIP-1559 fees" / method not found.
exec forge script script/DeployL1.s.sol:DeployL1 \
  --rpc-url "${L1_RPC_URL:-http://127.0.0.1:4444}" \
  --broadcast \
  --legacy \
  -vvv \
  "$@"

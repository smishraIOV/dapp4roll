#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=load-env.sh
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"
load_deploy_env
# Use `--legacy` if your L2 node does not implement EIP-1559 fee RPCs (harmless on many OP stacks).
exec forge script script/DeployL2.s.sol:DeployL2 \
  --rpc-url "${L2_RPC_URL:-http://127.0.0.1:8545}" \
  --broadcast \
  --legacy \
  -vvv \
  "$@"

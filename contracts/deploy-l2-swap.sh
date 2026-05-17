#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=load-env.sh
source "$(dirname "${BASH_SOURCE[0]}")/load-env.sh"
load_deploy_env

RPC="${L2_RPC_URL:-http://127.0.0.1:8545}"
PK="${PRIVATE_KEY:?PRIVATE_KEY not set — use repo-root .env or export}"

# MockSwap requires token0 < token1 (compare as lowercase hex strings)
T0="${L2_TOKEN_A:?L2_TOKEN_A not set in .env}"
T1="${L2_TOKEN_B:?L2_TOKEN_B not set in .env}"
Ta=$(printf '%s' "$T0" | tr '[:upper:]' '[:lower:]')
Tb=$(printf '%s' "$T1" | tr '[:upper:]' '[:lower:]')
if [[ "$Ta" < "$Tb" ]]; then
  TOKEN0="$T0"
  TOKEN1="$T1"
else
  TOKEN0="$T1"
  TOKEN1="$T0"
fi

forge build -q

echo "Deploying MockSwap(token0=$TOKEN0, token1=$TOKEN1) ..."

forge script script/DeployL2Swap.s.sol:DeployL2Swap \
  --rpc-url "$RPC" \
  --private-key "$PK" \
  --legacy \
  --broadcast

BROADCAST="broadcast/DeployL2Swap.s.sol/200133/run-latest.json"
ADDR=$(jq -r '.transactions[0].contractAddress // empty' "$BROADCAST")
if [[ -z "$ADDR" || "$ADDR" == "null" ]]; then
  ADDR=$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' "$BROADCAST" | head -1)
fi
if [[ -z "$ADDR" || "$ADDR" == "null" ]]; then
  echo "Deploy failed — see $BROADCAST" >&2
  exit 1
fi

echo ""
echo "VITE_MOCK_SWAP=$ADDR"
echo ""
echo "Verify:"
echo "  cast code $ADDR --rpc-url $RPC | wc -c"
echo "  cast receipt <txhash> --rpc-url $RPC   # status should be 1"

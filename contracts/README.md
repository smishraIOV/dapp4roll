# Contracts (Foundry)

`MockERC20` (L1), Optimism mintable ERC20 factory (L2), and `MockSwap` (constant-product AMM on L2).

## Build and test

```bash
forge test
forge build
```

**EVM target:** Modern EVM target (defaulting to Cancun in Solidity 0.8.24) with native PUSH0 enabled. Full explanation and testing compatibility: [../readme.md#important-testing-rollup-evm-compatibility-push0](../readme.md#important-testing-rollup-evm-compatibility-push0).

## Env and scripts

`PRIVATE_KEY` and token addresses live in the **repo-root** [`.env`](../.env). Foundry does not load that file automatically; use the shell helpers:

| Script | When |
|--------|------|
| `./deploy-l1.sh` | Deploy two L1 `MockERC20`s |
| `./deploy-l2.sh` | Create L2 mintable tokens + `MockSwap` (first time) |
| `./deploy-l2-swap.sh` | Redeploy `MockSwap` only (L2 tokens already in `.env`) |

All broadcast to L1/L2 with **`--legacy`** (Rootstock / many OP dev nodes lack EIP-1559 fee RPCs).

Manual equivalent:

```bash
set -a && source ../.env && set +a
forge script script/DeployL1.s.sol:DeployL1 --rpc-url http://127.0.0.1:4444 --broadcast --legacy -vvv
```

## Deploy outputs → `.env`

After each script, copy logged lines into repo-root `.env`:

| From logs | `.env` keys |
|-----------|-------------|
| L1 deploy | `L1_TOKEN_A`, `L1_TOKEN_B`, `VITE_L1_TOKEN_A`, `VITE_L1_TOKEN_B` |
| L2 deploy | `L2_TOKEN_A`, `L2_TOKEN_B`, `VITE_L2_TOKEN_*`, `VITE_MOCK_SWAP` |
| Swap-only | `VITE_MOCK_SWAP` (and `MOCK_SWAP` if you use it) |

`MockSwap` constructor requires `token0 < token1` by address; scripts sort `L2_TOKEN_A` / `L2_TOKEN_B` automatically.

## Verify a deploy

```bash
cast receipt <txhash> --rpc-url http://127.0.0.1:8545    # status: 1
cast code <MockSwap> --rpc-url http://127.0.0.1:8545 | wc -c   # large hex payload, not ~3
```

## Common failures

- **`CreateCollision` on `DeployL2`:** L2 token contracts already deployed. Set `L2_TOKEN_A/B` from existing `VITE_L2_TOKEN_*` and run `./deploy-l2-swap.sh`.
- **`createOptimismMintableERC20` reverts:** set `OPTIMISM_MINTABLE_ERC20_FACTORY` from your rollup genesis / `optimism_rollupConfig` (default `0x4200000000000000000000000000000000000012`).
- **Failed deploy address with no code:** do not use addresses from failed txs; redeploy after fixing Paris EVM / env.

End-to-end UI flow: [../readme.md](../readme.md).

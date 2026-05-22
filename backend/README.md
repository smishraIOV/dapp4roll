# Withdrawal API

Node service that builds **unsigned** L1 transactions for completing OP Stack L2 → L1 withdrawals (prove, resolve dispute game, finalize). No private keys; the browser wallet signs via wagmi.

## Run

From repo root (reads `../.env`):

```bash
cd backend && npm install && npm run dev
```

Default: `http://127.0.0.1:3001` (`WITHDRAW_API_PORT`). The Vite dev server proxies `/api` → this port.

## Env

Uses the same root `.env` as the frontend:

| Variable | Purpose |
|----------|---------|
| `L1_RPC_URL` / `VITE_L1_RPC_URL` | L1 JSON-RPC |
| `L2_RPC_URL` / `VITE_L2_RPC_URL` | L2 JSON-RPC |
| `L1_CHAIN_ID` / `VITE_L1_CHAIN_ID` | L1 chain id |
| `VITE_OPTIMISM_PORTAL` | OptimismPortal2 proxy |
| `VITE_DISPUTE_GAME_FACTORY` | DisputeGameFactory |
| `VITE_ANCHOR_STATE_REGISTRY` | AnchorStateRegistry (status checks) |

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | L1/L2 chain ids + config sanity |
| `GET` | `/withdrawals/timing-config` | Portal delay constants + `cast` hints (no L2 tx) |
| `GET` | `/withdrawals/:l2TxHash/status?proofSubmitter=0x…` | Status, dispute game flags, **timing table** |
| `GET` | `/withdrawals/:l2TxHash/tx/prove?proofSubmitter=0x…` | Unsigned prove tx |
| `GET` | `/withdrawals/:l2TxHash/tx/resolve-claim?proofSubmitter=0x…` | Unsigned `resolveClaim` tx |
| `GET` | `/withdrawals/:l2TxHash/tx/resolve?proofSubmitter=0x…` | Unsigned `resolve` tx |
| `GET` | `/withdrawals/:l2TxHash/tx/finalize?proofSubmitter=0x…` | Unsigned finalize tx |

`proofSubmitter` must be the connected wallet that initiated the L2 withdraw and will sign L1 steps.

## Status values

| Status | Meaning |
|--------|---------|
| `waiting-to-prove` | No dispute game yet for the withdrawal L2 block (batcher/proposer) |
| `ready-to-prove` | Game exists; submit prove on L1 |
| `waiting-to-finalize` | Proven; resolve game and/or wait for portal clocks |
| `ready-to-finalize` | `checkWithdrawal` would pass; finalize |
| `finalized` | Done |

## Implementation notes

- Does **not** use Multicall3 on L1 (sequential `eth_call`s for dispute games).
- Rootstock L1 RPC may return revert data as raw hex; `withdrawalStatus.ts` decodes selectors (e.g. `OptimismPortal_InvalidRootClaim`).
- `minL1FinalizeGas.ts` mirrors `rollup/cmd/withdraw-l1` SafeCall gas math for finalize.

## Layout

```
src/
  index.ts           Hono routes
  withdrawals.ts     Status + tx builders
  withdrawalStatus.ts Portal / anchor status (no viem multicall getGames)
  withdrawalTiming.ts On-chain delays + per-withdrawal stage estimates
  disputeGame.ts     resolveClaim / resolve encoding
  disputeGames.ts    findLatestGames without multicall
  waitToProve.ts     Poll for game covering L2 block
```

See [../readme.md](../readme.md) for the full dapp flow.

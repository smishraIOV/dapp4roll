# Bridge and swap on Rootstock L2 (PoC)

Small dapp: bridge RBTC and two mock ERC20s **L1 ↔ L2** (OP Stack on Rootstock regtest), swap on L2 via `MockSwap`, initiate L2 → L1 withdrawals from the UI.

| Component | Path |
|-----------|------|
| Contracts (Foundry) | [`contracts/`](contracts/) |
| Withdrawal API (Node + viem) | [`backend/`](backend/) |
| UI (Vite + wagmi) | [`frontend/`](frontend/) |
| Env template | [`.env.example`](.env.example) |

## Important: Testing Rollup EVM compatibility (PUSH0)

**All Foundry builds in this repo target modern EVM specifications (Cancun/Shanghai by default)**. We have explicitly removed the `evm_version = "paris"` pin in [`contracts/foundry.toml`](contracts/foundry.toml) to let Solidity 0.8.24 target modern features and compile with `PUSH0` natively.

### PUSH0 Compatibility Verification

To explicitly verify if our L2 OP Stack rollup execution layer supports the `PUSH0` opcode (EIP-3855), we have introduced:
1. Modern compiler settings in `foundry.toml` that generate `PUSH0` instructions for common zero pushes.
2. An intentional inline assembly Yul `push0()` instruction inside `MockSwap.sol` (`checkPush0()`).

#### Failure mode on unsupported networks:
If the L2 does not support `PUSH0`, contract deployments or execution of functions referencing it will fail:
- Deployment receipt `status: 0`
- `gasUsed` equals the tx gas limit (looks like out-of-gas)
- `cast estimate --create ...` or execution on L2 may report: **`invalid opcode: PUSH0`**

If this occurs, you will know the rollup's EVM is still constrained to Paris. If deployments and `checkPush0()` succeed, the L2 successfully supports Shanghai+!

## Prerequisites

Local nodes running (adjust ports if yours differ):

| Chain | RPC | Typical chain ID |
|-------|-----|------------------|
| L1 Rootstock regtest | `http://127.0.0.1:4444` | `33` |
| L2 (OP Stack) | `http://127.0.0.1:8545` | `200133` |
| Rollup admin RPC (optional) | `http://127.0.0.1:9545` | — |

```bash
cast chain-id --rpc-url http://127.0.0.1:4444
cast chain-id --rpc-url http://127.0.0.1:8545
cast rpc optimism_rollupConfig --rpc-url http://127.0.0.1:9545 | jq .
```

Wallet: import a regtest key from [Test accounts](#test-accounts-regtest-only) and add L1 + L2 as custom networks using the same RPC URLs and chain IDs as in `.env`.

## Reproducible flow

Do these in order after a **fresh** L1/L2 stack, or whenever addresses in `.env` no longer match on-chain code.

### 1. Environment

```bash
cp .env.example .env
```

Fill from your rollup (`deposit_contract_address`, bridge **proxy**, chain IDs). Deploy steps below overwrite token and swap lines.

**Critical:** `VITE_L1_STANDARD_BRIDGE` must be **`L1StandardBridgeProxy`**, not the implementation. The impl has `messenger() == 0` and ERC20 deposits revert. The UI warns if the impl address is detected.

`L1_TOKEN_*` / `VITE_L1_TOKEN_*` must be the same pair of addresses. `L2_TOKEN_*` / `VITE_L2_TOKEN_*` must match after L2 deploy.

### 2. Deploy contracts

From [`contracts/`](contracts/) (scripts load `PRIVATE_KEY` from repo-root `.env`):

```bash
cd contracts
./deploy-l1.sh          # MockERC20 A + B on L1 → copy L1_TOKEN_* and VITE_L1_TOKEN_* to .env
./deploy-l2.sh          # L2 mintable tokens + MockSwap (first time only)
# — or, if L2 tokens already exist (e.g. CreateCollision on redeploy):
./deploy-l2-swap.sh     # MockSwap only; needs L2_TOKEN_A/B in .env
```

See [PUSH0 / EVM compatibility](#important-testing-rollup-evm-compatibility-push0) above. More deploy detail: [`contracts/README.md`](contracts/README.md).

### 3. Run the withdrawal API + UI

Terminal 1 — builds proofs and encodes L1 txs (no private keys):

```bash
cd backend && npm install && npm run dev
```

Terminal 2 — Vite proxies `/rpc/l1`, `/rpc/l2`, and `/api` → backend:

```bash
cd frontend && npm install && npm run dev
```

Restart both after any `.env` change. Open the URL Vite prints (usually `http://localhost:5173`).

Set `VITE_DISPUTE_GAME_FACTORY` and `VITE_ANCHOR_STATE_REGISTRY` from your rollup deploy (`l1.json`); examples are in `.env.example`.

### 4. Exercise the app (connected as deployer / cow)

| Step | Network | UI action |
|------|---------|-----------|
| Deposit RBTC | L1 | Send RBTC to Optimism Portal |
| Deposit token A or B | L1 | Approve + deposit (uses L1 bridge **proxy**) |
| Add liquidity | L2 | Approve both tokens + add liquidity on `MockSwap` |
| Swap | L2 | Approve + swap (reserves update on success) |
| Withdraw RBTC or ERC20 | L2 | Withdraw from L2 (initiates bridge burn) |
| Complete withdrawal | L1 | **Complete L2 → L1 withdrawal** — prove → resolve claim → resolve game → finalize (wallet signs each step) |

**ERC20 L1 → L2:** wait for the L2 mint (seconds on regtest; depends on your batcher). Refresh L2 token balance before swapping.

**L2 → L1 (ERC20 and native RBTC use the same L1 wizard):**

1. Initiate on L2 (`bridgeERC20To` or `bridgeETHTo` + `msg.value`).
2. Open **Complete L2 → L1 withdrawal** with the L2 tx hash (auto-filled in localStorage after a successful L2 withdraw).
3. Use the **same wallet** for L2 initiate and every L1 step (prove / resolve / finalize). The API passes that address as `proofSubmitter`.
4. When status is **Ready to prove**, sign **1. Prove on L1**.
5. On PermissionedDisputeGame v2.x (`gameStatus=0` after prove):
   - **2a. Resolve claim** — after the dispute clock elapses (`maxClockDuration`, often ~300s on regtest; UI enables when the claim is resolvable).
   - **2b. Resolve game** — only after 2a (root claim resolved).
6. When status is **Ready to finalize**, sign **3. Finalize on L1** (RBTC unlocks native balance on L1; ERC20 unlocks on L1 bridge).

Your OP stack must run **sequencer + batcher + proposer** so a dispute game exists for the withdrawal L2 block.

The withdrawal API does **not** require Multicall3 on L1 (regtest has none at `0xcA11…`); reads use sequential `eth_call`s. Rootstock L1 RPC often returns revert data as raw hex; the backend handles that when classifying status.

**Wait times:** The **Complete L2 → L1 withdrawal** section shows a **timing table** (config + estimated remaining per stage) loaded from L1 on each status refresh. Values come from your deployed portal and dispute game — not hardcoded.

| Stage | On-chain source |
|-------|-----------------|
| Dispute game | Batcher/proposer (no fixed delay) |
| Resolve claim clock | `maxClockDuration` − `getChallengerDuration(0)` on the game |
| Proof maturity | `proofMaturityDelaySeconds` after `provenWithdrawals` timestamp |
| Game finality | `disputeGameFinalityDelaySeconds` after game `resolvedAt` |

To read delays manually, use the **Query delays with cast** list under the table, or [`backend/README.md`](backend/README.md). Example:

```bash
cast call $VITE_OPTIMISM_PORTAL "proofMaturityDelaySeconds()(uint256)" --rpc-url http://127.0.0.1:4444
cast call $VITE_OPTIMISM_PORTAL "disputeGameFinalityDelaySeconds()(uint256)" --rpc-url http://127.0.0.1:4444
cast call <dispute-game> "maxClockDuration()(uint64)" --rpc-url http://127.0.0.1:4444
```

On regtest, portal delays are often **60s** each; dispute `maxClockDuration` is often **300s**. Mine L1 blocks so timestamps advance.

**Native L2 withdraw:** leave headroom for `gas_limit × gas_price`; empty amount uses max minus `VITE_L2_WITHDRAW_GAS_LIMIT`. L1 finalize gas scales with the withdrawal’s `gasLimit` in the message (see [`backend/README.md`](backend/README.md)).

### 5. Sanity checks

```bash
# MockSwap deployed
cast code $VITE_MOCK_SWAP --rpc-url http://127.0.0.1:8545 | wc -c   # expect thousands, not 3

# Reserves after liquidity
cast call $VITE_MOCK_SWAP "reserve0()(uint256)" --rpc-url http://127.0.0.1:8545
cast call $VITE_MOCK_SWAP "reserve1()(uint256)" --rpc-url http://127.0.0.1:8545

# Withdrawal initiated (L2)
cast receipt <l2-tx-hash> --rpc-url http://127.0.0.1:8545   # status 1; bridge 0x4200…0010
```

## Docker

```bash
docker compose up --build
```

Open `http://localhost:8080`. Default RPC targets `host.docker.internal`; see commented overrides in `.env.example`.

**Note:** Docker currently builds only the **static frontend**. **L2 → L1 completion** still needs the withdrawal API: run `cd backend && npm run dev` on the host (or extend compose) and set `VITE_WITHDRAW_API_URL` to a URL the browser can reach.

## Test accounts (regtest only)

Never use on mainnet. Set `PRIVATE_KEY` in `.env` for deploy scripts.

| Label | Address | Private key |
|-------|---------|-------------|
| cow | `0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826` | `0xc85ef7d79691fe79573b1a7064c19c1a9819ebdbd1faaab1a8ec92344438aaf4` |
| cow1 | `0x7986b3df570230288501eea3d890bd66948c9b79` | `0x0c06818f82e04c564290b32ab86b25676731fc34e9a546108bf109194c8e3aae` |
| cow2 | `0x0a3aa774752ec2042c46548456c094a76c7f3a79` | `0x88fcad7d65de4bf854b88191df9bf38648545e7e5ea367dff6e025b06a28244d` |
| cow3 | `0xcf7cdbbb5f7ba79d3ffe74a0bba13fc0295f6036` | `0x1786958bf8781c0047f94c9bd7e39402cdadebef6f8faca6b503b991814f5e75` |

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|----------------|-----|
| L1 ERC20 deposit reverts / `call to non-contract address 0x0` | L1 bridge **impl** in `.env` | Use bridge **proxy**; restart `npm run dev` |
| `MockSwap` deploy `status: 0`, `gasUsed == gasLimit` | L2 rejects **`PUSH0`** in bytecode — see [PUSH0 section](#important-testing-rollup-evm-compatibility-push0) | `evm_version = "paris"` in `foundry.toml`; `forge build`; redeploy |
| `cast code` on swap ≈ 3 bytes | Wrong or failed deploy address | Run `./deploy-l2-swap.sh`; update `VITE_MOCK_SWAP` |
| `CreateCollision` on `./deploy-l2.sh` | L2 tokens already exist | `./deploy-l2-swap.sh` only |
| Swap / liquidity txs succeed but pool empty | `VITE_MOCK_SWAP` points at old chain | Redeploy swap; update `.env` |
| UI cannot read chain / CORS errors | Browser → RPC directly | Use `npm run dev` (Vite proxy), not raw RPC in browser for reads |
| L2 withdraw OK but no L1 tokens | Not finalized on L1 yet | Use **Complete L2 → L1 withdrawal**; ensure `backend` is running |
| Withdrawal API errors / failed to fetch | Backend down or wrong portal/DGF env | `cd backend && npm run dev`; check `VITE_*` portal + DGF addresses |
| Status **ready-to-prove** after prove on L1 | Stale backend or wrong `proofSubmitter` | Restart backend; connect the same wallet used to prove; refresh status |
| **Waiting…** with `gameStatus=0` for a long time | Dispute clock or resolve steps not done | Enable **2a** when ready, then **2b**; not only a passive wait |
| **2a** and **2b** both clickable at once | Old UI build | Pull latest frontend: **2b** only after **2a** (root `resolvedSubgames[0]`) |
| `resolveClaim` reverts on L1 | `ClockNotExpired` | Wait for `maxClockDuration`; keep L1 producing blocks |

## Reference: cast (optional)

L1 native deposit (use `VITE_OPTIMISM_PORTAL` from `.env`):

```bash
cast send $VITE_OPTIMISM_PORTAL \
  --legacy --value 0.001ether \
  --private-key <PK> --rpc-url http://127.0.0.1:4444
```

L2 native withdraw — initiate only (`VITE_L2_STANDARD_BRIDGE`, `VITE_MIN_GAS_LIMIT`):

```bash
cast send $VITE_L2_STANDARD_BRIDGE \
  "bridgeETHTo(address,uint32,bytes)" <recipient> $VITE_MIN_GAS_LIMIT 0x \
  --value <amount-wei> --gas-limit $VITE_L2_WITHDRAW_GAS_LIMIT \
  --legacy --private-key <PK> --rpc-url http://127.0.0.1:8545
```

Withdrawal status (backend must be running):

```bash
curl -s "http://127.0.0.1:3001/withdrawals/<l2-tx-hash>/status?proofSubmitter=<your-address>" | jq .
```

Replace portal/bridge addresses with values from your `optimism_rollupConfig` / `l1.json` if they differ from `.env.example`.

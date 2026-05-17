# Bridge and swap on Rootstock L2 (PoC)

Small dapp: bridge RBTC and two mock ERC20s **L1 ↔ L2** (OP Stack on Rootstock regtest), swap on L2 via `MockSwap`, initiate L2 → L1 withdrawals from the UI.

| Component | Path |
|-----------|------|
| Contracts (Foundry) | [`contracts/`](contracts/) |
| UI (Vite + wagmi) | [`frontend/`](frontend/) |
| Env template | [`.env.example`](.env.example) |

## Important: compile contracts for Paris EVM (L2 / `PUSH0`)

**All Foundry builds in this repo target `evm_version = "paris"`** ([`contracts/foundry.toml`](contracts/foundry.toml)). Do not remove or bump this to `shanghai` / `cancun` without re-testing deploys on your L2.

### Why

Our Rootstock OP Stack **L2 execution layer does not support the Shanghai opcode `PUSH0` (EIP-3855)**. Solidity **0.8.20+** with a post-Shanghai EVM target emits `PUSH0` in bytecode. Forge’s local simulation still succeeds, but on L2 the create transaction fails at runtime.

Typical failure mode (misleading):

- Receipt `status: 0`
- `gasUsed` equals the tx gas limit (looks like out-of-gas)
- `cast estimate --create …` on L2 may report: **`invalid opcode: PUSH0`**

Fix: keep **`evm_version = "paris"`**, run `forge build`, redeploy (`./deploy-l2-swap.sh`). Do not use contract addresses from failed deploy txs (no code on chain).

### TODO (investigate)

- [ ] Confirm the **exact EVM fork** our L2 node advertises / executes (vs L1), and whether `PUSH0` is the only mismatch or other post-Paris opcodes differ.
- [ ] Document whether the rollup can be configured to Shanghai+ so we can drop the Paris pin, or if Paris is the long-term target for this stack.

Until then, treat **Paris + no `PUSH0`** as a hard requirement for any contract deployed to this L2.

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

See [Important: compile contracts for Paris EVM](#important-compile-contracts-for-paris-evm-l2-push0) above. More deploy detail: [`contracts/README.md`](contracts/README.md).

### 3. Run the UI

```bash
cd frontend && npm install && npm run dev
```

Restart the dev server after any `.env` change. Open the URL Vite prints (usually `http://localhost:5173`).

The dev server proxies JSON-RPC at `/rpc/l1` and `/rpc/l2` so the browser avoids CORS to localhost nodes.

### 4. Exercise the app (connected as deployer / cow)

| Step | Network | UI action |
|------|---------|-----------|
| Deposit RBTC | L1 | Send RBTC to Optimism Portal |
| Deposit token A or B | L1 | Approve + deposit (uses L1 bridge **proxy**) |
| Add liquidity | L2 | Approve both tokens + add liquidity on `MockSwap` |
| Swap | L2 | Approve + swap (reserves update on success) |
| Withdraw RBTC or ERC20 | L2 | Withdraw from L2 (initiates bridge burn) |

**ERC20 L1 → L2:** wait for the L2 mint (seconds on regtest; depends on your batcher). Refresh L2 token balance before swapping.

**L2 → L1:** the UI only **initiates** withdrawal (`bridgeETHTo` / `bridgeERC20To` on L2 Standard Bridge `0x4200…0010`). Tokens appear on L1 after your rollup’s **prove + finalize** on `OptimismPortal` (not implemented in this PoC). Until then, L1 balances unchanged and L2 tokens are burned.

**Native L2 withdraw:** leave headroom for `gas_limit × gas_price`; empty amount uses max minus `VITE_L2_WITHDRAW_GAS_LIMIT`.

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
| `MockSwap` deploy `status: 0`, `gasUsed == gasLimit` | L2 rejects **`PUSH0`** in bytecode — see [Paris EVM section](#important-compile-contracts-for-paris-evm-l2-push0) | `evm_version = "paris"` in `foundry.toml`; `forge build`; redeploy |
| `cast code` on swap ≈ 3 bytes | Wrong or failed deploy address | Run `./deploy-l2-swap.sh`; update `VITE_MOCK_SWAP` |
| `CreateCollision` on `./deploy-l2.sh` | L2 tokens already exist | `./deploy-l2-swap.sh` only |
| Swap / liquidity txs succeed but pool empty | `VITE_MOCK_SWAP` points at old chain | Redeploy swap; update `.env` |
| UI cannot read chain / CORS errors | Browser → RPC directly | Use `npm run dev` (Vite proxy), not raw RPC in browser for reads |
| L2 withdraw OK but no L1 tokens | Normal until prove/finalize | Complete withdrawal on L1 via your rollup tooling |

## Reference: cast (optional)

L1 native deposit:

```bash
cast send 0xbD6Fb5bDD8399F5Ab048D85Ae9f0FF81c1259a06 \
  --legacy --value 0.001ether \
  --private-key <PK> --rpc-url http://127.0.0.1:4444
```

L2 native withdraw (initiate only):

```bash
cast send 0x4200000000000000000000000000000000000010 \
  "bridgeETHTo(address,uint32,bytes)" <recipient> 200000 0x \
  --value <amount-wei> --gas-limit 200000 \
  --legacy --private-key <PK> --rpc-url http://127.0.0.1:8545
```

Replace portal/bridge addresses with values from your `optimism_rollupConfig` if they differ.

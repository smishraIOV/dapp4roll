const ZERO = '0x0000000000000000000000000000000000000000' as const

/** OP deploy: calling the impl directly breaks deposits (messenger = 0). Use the proxy. */
export const L1_STANDARD_BRIDGE_IMPL = '0x61525EaaCDdB97D9184aFc205827E6A4fd0Bf62A' as const

function reqAddr(name: keyof ImportMetaEnv, fallback: `0x${string}` = ZERO): `0x${string}` {
  const v = import.meta.env[name] as string | undefined
  if (v && /^0x[a-fA-F0-9]{40}$/.test(v)) return v as `0x${string}`
  return fallback
}

function reqInt(name: keyof ImportMetaEnv, fallback: number): number {
  const v = import.meta.env[name]
  const n = typeof v === 'string' ? Number.parseInt(v, 10) : Number.NaN
  return Number.isFinite(n) ? n : fallback
}

function reqUrl(name: keyof ImportMetaEnv, fallback: string): string {
  const v = import.meta.env[name] as string | undefined
  return v && v.startsWith('http') ? v : fallback
}

/** Direct node URLs from `.env` (wallet / cast). */
export const directL1Rpc = reqUrl('VITE_L1_RPC_URL', 'http://127.0.0.1:4444')
export const directL2Rpc = reqUrl('VITE_L2_RPC_URL', 'http://127.0.0.1:8545')

/** Browser RPC: Vite dev proxy path (same-origin, no CORS). */
export function browserL1Rpc(): string {
  return import.meta.env.DEV ? '/rpc/l1' : directL1Rpc
}
export function browserL2Rpc(): string {
  return import.meta.env.DEV ? '/rpc/l2' : directL2Rpc
}

export const env = {
  l1Rpc: browserL1Rpc(),
  l2Rpc: browserL2Rpc(),
  l1ChainId: reqInt('VITE_L1_CHAIN_ID', 33),
  l2ChainId: reqInt('VITE_L2_CHAIN_ID', 901),
  optimismPortal: reqAddr('VITE_OPTIMISM_PORTAL', '0xbD6Fb5bDD8399F5Ab048D85Ae9f0FF81c1259a06'),
  l1StandardBridge: reqAddr('VITE_L1_STANDARD_BRIDGE', ZERO),
  l2StandardBridge: reqAddr('VITE_L2_STANDARD_BRIDGE', '0x4200000000000000000000000000000000000010'),
  l1TokenA: reqAddr('VITE_L1_TOKEN_A'),
  l1TokenB: reqAddr('VITE_L1_TOKEN_B'),
  l2TokenA: reqAddr('VITE_L2_TOKEN_A'),
  l2TokenB: reqAddr('VITE_L2_TOKEN_B'),
  mockSwap: reqAddr('VITE_MOCK_SWAP'),
  disputeGameFactory: reqAddr('VITE_DISPUTE_GAME_FACTORY', '0xdFb33107588bb5f1459294F04D36c93CAD6c837b'),
  anchorStateRegistry: reqAddr('VITE_ANCHOR_STATE_REGISTRY', '0x5538Ac736E000A65C675425f97E5fDa5A9B40556'),
  minGasLimit: BigInt(reqInt('VITE_MIN_GAS_LIMIT', 350_000)),
  l2WithdrawGasLimit: BigInt(reqInt('VITE_L2_WITHDRAW_GAS_LIMIT', 400_000)),
  withdrawApiUrl: reqUrl('VITE_WITHDRAW_API_URL', 'http://127.0.0.1:3001'),
}

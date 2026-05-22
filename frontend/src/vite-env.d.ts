/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_L1_RPC_URL: string
  readonly VITE_L2_RPC_URL: string
  readonly VITE_L1_CHAIN_ID: string
  readonly VITE_L2_CHAIN_ID: string
  readonly VITE_OPTIMISM_PORTAL: `0x${string}`
  readonly VITE_L1_STANDARD_BRIDGE: `0x${string}`
  readonly VITE_L2_STANDARD_BRIDGE: `0x${string}`
  readonly VITE_L1_TOKEN_A: `0x${string}`
  readonly VITE_L1_TOKEN_B: `0x${string}`
  readonly VITE_L2_TOKEN_A: `0x${string}`
  readonly VITE_L2_TOKEN_B: `0x${string}`
  readonly VITE_MOCK_SWAP: `0x${string}`
  readonly VITE_MIN_GAS_LIMIT: string
  readonly VITE_L2_WITHDRAW_GAS_LIMIT: string
  readonly VITE_DISPUTE_GAME_FACTORY: `0x${string}`
  readonly VITE_ANCHOR_STATE_REGISTRY: `0x${string}`
  readonly VITE_WITHDRAW_API_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

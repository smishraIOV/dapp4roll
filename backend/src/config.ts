import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'
import type { Address } from 'viem'
import {
  defineL1OpStackChain,
  defineL2OpStackChain,
  loadAddressesFromEnv,
} from './lib/chains.js'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
config({ path: path.join(rootDir, '.env') })

function envStr(key: string, fallback: string): string {
  return process.env[key]?.trim() || fallback
}

function envInt(key: string, fallback: number): number {
  const n = Number.parseInt(process.env[key] ?? '', 10)
  return Number.isFinite(n) ? n : fallback
}

function envAddr(key: string, fallback = ''): Address {
  const v = process.env[key]?.trim() || fallback
  if (!/^0x[a-fA-F0-9]{40}$/.test(v)) {
    throw new Error(`Invalid or missing address env ${key}`)
  }
  return v as Address
}

const l1Rpc = envStr('L1_RPC_URL', envStr('VITE_L1_RPC_URL', 'http://127.0.0.1:4444'))
const l2Rpc = envStr('L2_RPC_URL', envStr('VITE_L2_RPC_URL', 'http://127.0.0.1:8545'))
const l1ChainId = envInt('L1_CHAIN_ID', envInt('VITE_L1_CHAIN_ID', 33))
const l2ChainId = envInt('L2_CHAIN_ID', envInt('VITE_L2_CHAIN_ID', 200133))

const addresses = loadAddressesFromEnv({
  portal: envStr('VITE_OPTIMISM_PORTAL', envStr('OPTIMISM_PORTAL', '0x8b29eCE9746AFc398c9BAFF9b994A3f0Ed529dd6')),
  disputeGameFactory: envStr(
    'VITE_DISPUTE_GAME_FACTORY',
    envStr('DISPUTE_GAME_FACTORY', '0xdFb33107588bb5f1459294F04D36c93CAD6c837b'),
  ),
  anchorStateRegistry: envStr(
    'VITE_ANCHOR_STATE_REGISTRY',
    envStr('ANCHOR_STATE_REGISTRY', '0x5538Ac736E000A65C675425f97E5fDa5A9B40556'),
  ),
})

export const appConfig = {
  port: envInt('WITHDRAW_API_PORT', 3001),
  l1Rpc,
  l2Rpc,
  l1ChainId,
  l2ChainId,
  addresses,
  portal: addresses.portal,
  disputeGameFactory: addresses.disputeGameFactory,
  anchorStateRegistry: addresses.anchorStateRegistry as Address,
}

export const l1Chain = defineL1OpStackChain(l1ChainId, 'Rootstock L1', l1Rpc, addresses)
export const l2Chain = defineL2OpStackChain(l2ChainId, 'OP Stack L2', l2Rpc)

import { defineChain } from 'viem'
import { chainConfig } from 'viem/op-stack'
import type { Address } from 'viem'

export type OpStackAddresses = {
  portal: Address
  disputeGameFactory: Address
  anchorStateRegistry?: Address
}

export function loadAddressesFromEnv(env: {
  portal: string
  disputeGameFactory: string
  anchorStateRegistry?: string
}): OpStackAddresses {
  const portal = env.portal as Address
  const disputeGameFactory = env.disputeGameFactory as Address
  const anchorStateRegistry = env.anchorStateRegistry
    ? (env.anchorStateRegistry as Address)
    : undefined
  return { portal, disputeGameFactory, anchorStateRegistry }
}

export function defineL1OpStackChain(
  id: number,
  name: string,
  rpcUrl: string,
  addresses: OpStackAddresses,
) {
  return defineChain({
    id,
    name,
    nativeCurrency: { name: 'RBTC', symbol: 'RBTC', decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
    contracts: {
      ...chainConfig.contracts,
      portal: { [id]: { address: addresses.portal } },
      disputeGameFactory: { [id]: { address: addresses.disputeGameFactory } },
    },
  })
}

export function defineL2OpStackChain(id: number, name: string, rpcUrl: string) {
  return defineChain({
    id,
    name,
    nativeCurrency: { name: 'RBTC', symbol: 'RBTC', decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
    ...chainConfig,
  })
}

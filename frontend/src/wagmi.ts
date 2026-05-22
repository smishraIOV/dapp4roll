import { createConfig, http } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { defineChain } from 'viem'
import { browserL1Rpc, browserL2Rpc, env } from './env'

const l1Rpc = browserL1Rpc()
const l2Rpc = browserL2Rpc()

export const l1Chain = defineChain({
  id: env.l1ChainId,
  name: 'Rootstock L1',
  nativeCurrency: { name: 'RBTC', symbol: 'RBTC', decimals: 18 },
  rpcUrls: { default: { http: [l1Rpc] } },
})

export const l2Chain = defineChain({
  id: env.l2ChainId,
  name: 'OP Stack L2',
  nativeCurrency: { name: 'RBTC', symbol: 'RBTC', decimals: 18 },
  rpcUrls: { default: { http: [l2Rpc] } },
})

export const wagmiConfig = createConfig({
  chains: [l1Chain, l2Chain],
  connectors: [injected()],
  batch: { multicall: false },
  transports: {
    [l1Chain.id]: http(l1Rpc),
    [l2Chain.id]: http(l2Rpc),
  },
})

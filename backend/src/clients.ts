import { createPublicClient, http } from 'viem'
import { publicActionsL1, publicActionsL2 } from 'viem/op-stack'
import { appConfig, l1Chain, l2Chain } from './config.js'

export const publicClientL1 = createPublicClient({
  chain: l1Chain,
  transport: http(appConfig.l1Rpc),
  batch: { multicall: false },
}).extend(publicActionsL1())

export const publicClientL2 = createPublicClient({
  chain: l2Chain,
  transport: http(appConfig.l2Rpc),
  batch: { multicall: false },
}).extend(publicActionsL2())

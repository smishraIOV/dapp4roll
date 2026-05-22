import {
  encodeFunctionData,
  type Address,
  type Hex,
} from 'viem'
import { readContract } from 'viem/actions'
import { publicClientL1 } from './clients.js'
import { faultDisputeGameAbi } from './abis.js'

export type GameResolveState = {
  gameAddress: Address
  version: string
  status: number
  isStub: boolean
  needsResolveClaim: boolean
  needsResolve: boolean
  /** Claim index for the next resolveClaim tx (root = 0). */
  nextResolveClaimIndex: number | null
}

export async function readGameResolveState(gameAddress: Address): Promise<GameResolveState> {
  const [version, status, rootResolved] = await Promise.all([
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'version',
    }),
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'status',
    }),
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'resolvedSubgames',
      args: [0n],
    }).catch(() => false),
  ])
  const isStub = version === '1.0.0'
  const st = Number(status)
  const inProgress = st === 0
  // resolve() requires resolvedSubgames[0]; stub games skip resolveClaim.
  const needsResolveClaim = !isStub && inProgress && !rootResolved
  const needsResolve = inProgress && (isStub || rootResolved)
  return {
    gameAddress,
    version,
    status: st,
    isStub,
    needsResolveClaim,
    needsResolve,
    nextResolveClaimIndex: needsResolveClaim ? 0 : null,
  }
}

export function encodeResolveClaimTx(
  gameAddress: Address,
  claimIndex = 0,
): {
  to: Address
  data: Hex
  value: bigint
  gas: bigint
} {
  return {
    to: gameAddress,
    data: encodeFunctionData({
      abi: faultDisputeGameAbi,
      functionName: 'resolveClaim',
      args: [BigInt(claimIndex), 0n],
    }),
    value: 0n,
    gas: 200_000n,
  }
}

export function encodeResolveTx(gameAddress: Address): {
  to: Address
  data: Hex
  value: bigint
  gas: bigint
} {
  return {
    to: gameAddress,
    data: encodeFunctionData({
      abi: faultDisputeGameAbi,
      functionName: 'resolve',
    }),
    value: 0n,
    gas: 200_000n,
  }
}

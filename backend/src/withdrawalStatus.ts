import { BaseError, ContractFunctionRevertedError } from 'viem'
import type { Address, Hex, TransactionReceipt } from 'viem'
import { readContract } from 'viem/actions'
import { getPortalVersion, getWithdrawals } from 'viem/op-stack'
import { publicClientL1 } from './clients.js'
import { appConfig } from './config.js'
import { anchorStateRegistryAbi, portal2Abi } from './abis.js'
import { getDisputeGame, GameNotFoundError } from './disputeGames.js'

export type WithdrawalStatusResult =
  | 'waiting-to-prove'
  | 'ready-to-prove'
  | 'waiting-to-finalize'
  | 'ready-to-finalize'
  | 'finalized'

const portalParams = {
  portalAddress: appConfig.portal,
  disputeGameFactoryAddress: appConfig.disputeGameFactory,
} as const

/** Collect messages from the full viem / RPC error chain (not only `.cause`). */
function errorText(error: unknown): string {
  const parts: string[] = []
  const seen = new Set<unknown>()
  let cur: unknown = error
  while (cur && typeof cur === 'object' && !seen.has(cur)) {
    seen.add(cur)
    if (cur instanceof BaseError) {
      parts.push(cur.shortMessage, cur.message, cur.details ?? '')
    } else if (cur instanceof Error) {
      parts.push(cur.message)
    }
    cur = cur instanceof Error ? cur.cause : undefined
  }
  return parts.join(' ').toLowerCase()
}

/** Portal custom-error selectors (Rootstock RPC often omits decoded error names). */
const INVALID_ROOT_CLAIM_SELECTOR = '0x332a57f8'
const PROOF_NOT_OLD_ENOUGH_SELECTOR = '0xd9bc01be'

function revertDataFromError(error: unknown): Hex | undefined {
  const seen = new Set<unknown>()
  let cur: unknown = error
  while (cur && typeof cur === 'object' && !seen.has(cur)) {
    seen.add(cur)
    const data = (cur as { data?: unknown }).data
    if (typeof data === 'string' && data.startsWith('0x') && data.length >= 10) {
      return data as Hex
    }
    const nested = (cur as { cause?: unknown }).cause
    cur = nested
  }
  return undefined
}

function isExpectedPortalRevert(error: unknown): boolean {
  const text = errorText(error)
  if (text.includes('revert') || text.includes('vm exception')) return true
  const data = revertDataFromError(error)
  if (
    data?.startsWith(INVALID_ROOT_CLAIM_SELECTOR) ||
    data?.toLowerCase().startsWith('0x') // any encoded custom error from eth_call
  ) {
    return true
  }
  const known = [
    'unproven',
    'invalidgametype',
    'legacygame',
    'proofnotoldenough',
    'invalidrootclaim',
    'invalidprooftimestamp',
    'not been proven',
    'not matured',
    'not been finalized',
    'air-gap',
    'invalid game type',
    'optimismportal_unproven',
  ]
  return known.some((k) => text.includes(k))
}

function statusFromCheckWithdrawalRevert(error: unknown): WithdrawalStatusResult {
  const text = errorText(error)
  const data = revertDataFromError(error)
  if (
    text.includes('not matured') ||
    text.includes('not been finalized') ||
    text.includes('air-gap') ||
    text.includes('proofnotoldenough') ||
    data?.startsWith(PROOF_NOT_OLD_ENOUGH_SELECTOR)
  ) {
    return 'waiting-to-finalize'
  }
  return 'ready-to-prove'
}

async function statusFromProvenGame(
  disputeGameAddress: Address,
  checkWithdrawalError?: unknown,
): Promise<WithdrawalStatusResult> {
  const anchorStateRegistry = await readContract(publicClientL1, {
    abi: portal2Abi,
    address: appConfig.portal,
    functionName: 'anchorStateRegistry',
  })
  const [proper, respected, gameFinalized] = await Promise.all([
    readContract(publicClientL1, {
      abi: anchorStateRegistryAbi,
      address: anchorStateRegistry,
      functionName: 'isGameProper',
      args: [disputeGameAddress],
    }),
    readContract(publicClientL1, {
      abi: anchorStateRegistryAbi,
      address: anchorStateRegistry,
      functionName: 'isGameRespected',
      args: [disputeGameAddress],
    }),
    readContract(publicClientL1, {
      abi: anchorStateRegistryAbi,
      address: anchorStateRegistry,
      functionName: 'isGameFinalized',
      args: [disputeGameAddress],
    }),
  ])
  if (!proper || !respected) return 'ready-to-prove'
  if (!gameFinalized) return 'waiting-to-finalize'

  const text = checkWithdrawalError ? errorText(checkWithdrawalError) : ''
  const data = checkWithdrawalError ? revertDataFromError(checkWithdrawalError) : undefined
  if (
    text.includes('proofnotoldenough') ||
    data?.startsWith(PROOF_NOT_OLD_ENOUGH_SELECTOR)
  ) {
    return 'waiting-to-finalize'
  }
  return 'ready-to-prove'
}

/**
 * Fault-proof portal (v3+) withdrawal status without viem `getGames` multicall.
 * @param proofSubmitter Connected wallet that will prove/finalize on L1.
 */
export async function getWithdrawalStatusFromReceipt(
  receipt: TransactionReceipt,
  proofSubmitter: Address,
  options?: { gameLimit?: number; logIndex?: number },
): Promise<WithdrawalStatusResult> {
  const { gameLimit = 100, logIndex = 0 } = options ?? {}

  const version = await getPortalVersion(publicClientL1, portalParams)
  if (version.major < 3) {
    throw new Error('Portal version < 3 is not supported by this API (fault proofs required)')
  }

  const withdrawal = getWithdrawals({ logs: receipt.logs })[logIndex]
  if (!withdrawal) {
    throw new Error(`No withdrawal log at index ${logIndex} in ${receipt.transactionHash}`)
  }

  const portal = appConfig.portal
  const withdrawalHash = withdrawal.withdrawalHash

  const finalized = await readContract(publicClientL1, {
    abi: portal2Abi,
    address: portal,
    functionName: 'finalizedWithdrawals',
    args: [withdrawalHash],
  }).catch(() => false)
  if (finalized) return 'finalized'

  let proven: readonly [Address, bigint] | null = null
  try {
    proven = (await readContract(publicClientL1, {
      abi: portal2Abi,
      address: portal,
      functionName: 'provenWithdrawals',
      args: [withdrawalHash, proofSubmitter],
    })) as readonly [Address, bigint]
  } catch {
    proven = null
  }
  const provenAt = proven?.[1] ?? 0n

  if (provenAt === 0n) {
    try {
      await getDisputeGame(receipt.blockNumber, { limit: gameLimit })
      return 'ready-to-prove'
    } catch (e) {
      if (e instanceof GameNotFoundError) return 'waiting-to-prove'
      throw e
    }
  }

  try {
    await readContract(publicClientL1, {
      abi: portal2Abi,
      address: portal,
      functionName: 'checkWithdrawal',
      args: [withdrawalHash, proofSubmitter],
    })
    return 'ready-to-finalize'
  } catch (error) {
    const disputeGameAddress = proven![0]
    if (error instanceof ContractFunctionRevertedError || isExpectedPortalRevert(error)) {
      const text = errorText(error)
      const data = revertDataFromError(error)
      const invalidRootClaim =
        text.includes('invalidrootclaim') ||
        text.includes('optimismportal_invalidrootclaim') ||
        data?.startsWith(INVALID_ROOT_CLAIM_SELECTOR)
      if (invalidRootClaim || text.includes('proofnotoldenough') || data?.startsWith(PROOF_NOT_OLD_ENOUGH_SELECTOR)) {
        return statusFromProvenGame(disputeGameAddress, error)
      }
      const fallback = statusFromCheckWithdrawalRevert(error)
      if (fallback === 'waiting-to-finalize') return fallback
      return statusFromProvenGame(disputeGameAddress, error)
    }
    throw error
  }
}

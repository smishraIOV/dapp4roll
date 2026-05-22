import { env } from './env'

const apiBase = import.meta.env.DEV ? '/api' : env.withdrawApiUrl

export type WithdrawalStatus = {
  l2TxHash: string
  l2BlockNumber: string
  withdrawalHash: string
  proofSubmitter: string
  status:
    | 'waiting-to-prove'
    | 'ready-to-prove'
    | 'waiting-to-finalize'
    | 'ready-to-finalize'
    | 'finalized'
  disputeGameAddress: string | null
  gameResolve: {
    gameAddress: string
    version: string
    status: number
    isStub: boolean
    needsResolveClaim: boolean
    needsResolve: boolean
  } | null
  needsResolveClaim: boolean
  needsResolve: boolean
  timing?: WithdrawalTiming
}

export type WithdrawalTiming = {
  l1Timestamp: number
  portal: {
    address: string
    proofMaturityDelaySeconds: number
    disputeGameFinalityDelaySeconds: number
  }
  cast: Record<string, string>
  stages: Array<{
    id: string
    label: string
    configSeconds: number | null
    eligibleAt: number | null
    remainingSeconds: number | null
    state: 'done' | 'active' | 'waiting' | 'n/a'
    note: string
  }>
}

export type UnsignedTx = {
  step: string
  chainId: number
  to: `0x${string}`
  data: `0x${string}`
  value: string
  gas: string
}

async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${apiBase}${path}`)
  const body = (await res.json()) as T & { error?: string }
  if (!res.ok) throw new Error((body as { error?: string }).error ?? res.statusText)
  return body
}

export function fetchWithdrawalStatus(l2TxHash: string, proofSubmitter: string) {
  return apiGet<WithdrawalStatus>(
    `/withdrawals/${l2TxHash}/status?proofSubmitter=${proofSubmitter}`,
  )
}

export function fetchProveTx(l2TxHash: string, proofSubmitter: string) {
  return apiGet<UnsignedTx>(`/withdrawals/${l2TxHash}/tx/prove?proofSubmitter=${proofSubmitter}`)
}

export function fetchResolveClaimTx(l2TxHash: string, proofSubmitter: string) {
  return apiGet<UnsignedTx>(
    `/withdrawals/${l2TxHash}/tx/resolve-claim?proofSubmitter=${proofSubmitter}`,
  )
}

export function fetchResolveTx(l2TxHash: string, proofSubmitter: string) {
  return apiGet<UnsignedTx>(`/withdrawals/${l2TxHash}/tx/resolve?proofSubmitter=${proofSubmitter}`)
}

export function fetchFinalizeTx(l2TxHash: string, proofSubmitter: string) {
  return apiGet<UnsignedTx>(
    `/withdrawals/${l2TxHash}/tx/finalize?proofSubmitter=${proofSubmitter}`,
  )
}

export const LAST_L2_WITHDRAW_TX_KEY = 'dapp4roll:lastL2WithdrawTx'

import { useCallback, useEffect, useState } from 'react'
import { useAccount, useSendTransaction, useSwitchChain, useWaitForTransactionReceipt } from 'wagmi'
import type { Hash } from 'viem'
import { l1Chain } from './wagmi'
import {
  fetchFinalizeTx,
  fetchProveTx,
  fetchResolveClaimTx,
  fetchResolveTx,
  fetchWithdrawalStatus,
  LAST_L2_WITHDRAW_TX_KEY,
  type WithdrawalStatus,
} from './withdrawalApi'
import { WithdrawTimingTable } from './WithdrawTimingTable'

const STATUS_LABEL: Record<WithdrawalStatus['status'], string> = {
  'waiting-to-prove': 'Waiting for dispute game (batcher + proposer)',
  'ready-to-prove': 'Ready to prove on L1',
  'waiting-to-finalize': 'Waiting (proof maturity / game finality)',
  'ready-to-finalize': 'Ready to finalize on L1',
  finalized: 'Finalized — funds on L1',
}

export function WithdrawComplete() {
  const { address, isConnected } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const [l2TxHash, setL2TxHash] = useState(() => localStorage.getItem(LAST_L2_WITHDRAW_TX_KEY) ?? '')
  const [status, setStatus] = useState<WithdrawalStatus | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [l1Hash, setL1Hash] = useState<Hash | undefined>()

  const { sendTransactionAsync, isPending: sending } = useSendTransaction()
  const { isLoading: confirming, isSuccess: l1Confirmed } = useWaitForTransactionReceipt({
    hash: l1Hash,
    chainId: l1Chain.id,
  })

  const refreshStatus = useCallback(async () => {
    if (!l2TxHash || !address || !/^0x[a-fA-F0-9]{64}$/.test(l2TxHash)) return
    try {
      const s = await fetchWithdrawalStatus(l2TxHash, address)
      setStatus(s)
      setErr(null)
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [l2TxHash, address])

  useEffect(() => {
    if (!isConnected || !l2TxHash) return
    void refreshStatus()
    const id = setInterval(() => void refreshStatus(), 8_000)
    return () => clearInterval(id)
  }, [isConnected, l2TxHash, refreshStatus])

  useEffect(() => {
    if (l1Confirmed) void refreshStatus()
  }, [l1Confirmed, refreshStatus])

  async function signL1Tx(fetchTx: () => Promise<{ to: `0x${string}`; data: `0x${string}`; gas: string }>) {
    if (!address) throw new Error('Connect wallet')
    setErr(null)
    setBusy(true)
    try {
      if (switchChainAsync) await switchChainAsync({ chainId: l1Chain.id })
      const tx = await fetchTx()
      const hash = await sendTransactionAsync({
        chainId: l1Chain.id,
        to: tx.to,
        data: tx.data,
        value: 0n,
        gas: BigInt(tx.gas),
        type: 'legacy',
      })
      setL1Hash(hash)
    } finally {
      setBusy(false)
    }
  }

  const canProve = status?.status === 'ready-to-prove'
  const canFinalize = status?.status === 'ready-to-finalize'
  const canResolveClaim = Boolean(status?.needsResolveClaim)
  const canResolveGame = Boolean(status?.needsResolve && !status?.needsResolveClaim)

  return (
    <section className="section">
      <h2>Complete L2 → L1 withdrawal</h2>
      <p className="muted small">
        After initiating withdraw on L2, prove and finalize on L1 (wallet signs each step). Start{' '}
        <code>cd backend && npm run dev</code> alongside the UI. Requires batcher + proposer on your
        rollup.
      </p>
      <div className="row">
        <label>
          L2 withdrawal tx hash
          <input
            value={l2TxHash}
            onChange={(e) => setL2TxHash(e.target.value.trim())}
            placeholder="0x…"
            style={{ minWidth: '28rem' }}
          />
        </label>
        <button type="button" disabled={!isConnected || !l2TxHash} onClick={() => void refreshStatus()}>
          Refresh status
        </button>
      </div>
      {status && (
        <>
          <p className="muted small">
            Status: <strong>{STATUS_LABEL[status.status]}</strong>
            {status.disputeGameAddress && (
              <>
                {' '}
                · game <code>{status.disputeGameAddress.slice(0, 10)}…</code>
              </>
            )}
            {status.gameResolve && (
              <>
                {' '}
                · v{status.gameResolve.version} gameStatus={status.gameResolve.status}
              </>
            )}
          </p>
          {status.timing && <WithdrawTimingTable timing={status.timing} />}
        </>
      )}
      <div className="row">
        <button type="button" disabled={!isConnected || !canProve || busy || sending} onClick={() => void signL1Tx(() => fetchProveTx(l2TxHash, address!))}>
          1. Prove on L1
        </button>
        <button
          type="button"
          disabled={!isConnected || !canResolveClaim || busy || sending}
          onClick={() => void signL1Tx(() => fetchResolveClaimTx(l2TxHash, address!))}
        >
          2a. Resolve claim
        </button>
        <button
          type="button"
          disabled={!isConnected || !canResolveGame || busy || sending}
          onClick={() => void signL1Tx(() => fetchResolveTx(l2TxHash, address!))}
        >
          2b. Resolve game
        </button>
        <button
          type="button"
          disabled={!isConnected || !canFinalize || busy || sending}
          onClick={() => void signL1Tx(() => fetchFinalizeTx(l2TxHash, address!))}
        >
          3. Finalize on L1
        </button>
      </div>
      {(busy || sending || (l1Hash && confirming)) && (
        <p className="muted">L1 transaction pending — confirm in wallet…</p>
      )}
      {l1Hash && l1Confirmed && <p className="ok">L1 tx included: {l1Hash}</p>}
      {err && <p className="err">{err}</p>}
    </section>
  )
}

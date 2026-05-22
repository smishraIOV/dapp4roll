import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  useAccount,
  useBalance,
  useChainId,
  useConnect,
  useDisconnect,
  useBytecode,
  useGasPrice,
  useReadContract,
  useSendTransaction,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi'
import { formatEther, parseEther, zeroAddress } from 'viem'
import { l1Chain, l2Chain, wagmiConfig } from './wagmi'
import { env, L1_STANDARD_BRIDGE_IMPL } from './env'
import { sortedPairTokens } from './pair'
import { erc20Abi, l1StandardBridgeAbi, l2StandardBridgeAbi, mockSwapAbi } from './abis'
import { LAST_L2_WITHDRAW_TX_KEY } from './withdrawalApi'
import { WithdrawComplete } from './WithdrawComplete'
import './App.css'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export default function App() {
  const { address, isConnected } = useAccount()
  const chainId = useChainId()
  const { connect, connectors, isPending: connectPending } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain, switchChainAsync } = useSwitchChain()
  const [err, setErr] = useState<string | null>(null)

  const { data: l1Bal, isError: l1BalError } = useBalance({ address, chainId: l1Chain.id, query: { enabled: !!address } })
  const { data: l2Bal, isError: l2BalError } = useBalance({ address, chainId: l2Chain.id, query: { enabled: !!address } })
  const { data: l2GasPrice } = useGasPrice({ chainId: l2Chain.id })

  const { sendTransactionAsync, isPending: sendingNative } = useSendTransaction()
  const { writeContractAsync, data: writeHash, isPending: writing, reset: resetWrite } = useWriteContract()
  const { isLoading: confirming, isSuccess: confirmed, isError: confirmError, data: writeReceipt } =
    useWaitForTransactionReceipt({
      hash: writeHash,
    })

  useEffect(() => {
    if (confirmed && writeHash && writeReceipt?.chainId === l2Chain.id) {
      localStorage.setItem(LAST_L2_WITHDRAW_TX_KEY, writeHash)
    }
  }, [confirmed, writeHash, writeReceipt?.chainId])

  const [depositEth, setDepositEth] = useState('0.01')
  const [withdrawEth, setWithdrawEth] = useState('')
  const [erc20Amt, setErc20Amt] = useState('10')
  const [swapAmt, setSwapAmt] = useState('1')
  const [liq0, setLiq0] = useState('5')
  const [liq1, setLiq1] = useState('10')

  const l1BridgeOk = env.l1StandardBridge !== zeroAddress
  const l1BridgeIsImpl =
    env.l1StandardBridge.toLowerCase() === L1_STANDARD_BRIDGE_IMPL.toLowerCase()
  const tokensOk =
    env.l1TokenA !== zeroAddress &&
    env.l1TokenB !== zeroAddress &&
    env.l2TokenA !== zeroAddress &&
    env.l2TokenB !== zeroAddress
  const swapOk = env.mockSwap !== zeroAddress

  const pair = useMemo(() => {
    if (!tokensOk) return null
    return sortedPairTokens(env.l2TokenA, env.l2TokenB)
  }, [tokensOk, env.l2TokenA, env.l2TokenB])

  const { data: swapBytecode } = useBytecode({
    address: env.mockSwap,
    chainId: l2Chain.id,
    query: { enabled: swapOk },
  })
  const swapDeployed = Boolean(swapBytecode && swapBytecode !== '0x' && swapBytecode.length > 4)

  const { data: r0, isError: reservesError } = useReadContract({
    address: env.mockSwap,
    abi: mockSwapAbi,
    functionName: 'reserve0',
    chainId: l2Chain.id,
    query: { enabled: swapOk && swapDeployed },
  })
  const { data: r1 } = useReadContract({
    address: env.mockSwap,
    abi: mockSwapAbi,
    functionName: 'reserve1',
    chainId: l2Chain.id,
    query: { enabled: swapOk && swapDeployed },
  })

  const maxWithdrawWei = useMemo(() => {
    if (!l2Bal?.value || !l2GasPrice) return 0n
    const pad = env.l2WithdrawGasLimit * l2GasPrice
    const v = l2Bal.value - pad
    return v > 0n ? v : 0n
  }, [l2Bal?.value, l2GasPrice])

  async function depositNative() {
    setErr(null)
    try {
      if (!address) throw new Error('Connect wallet')
      if (chainId !== l1Chain.id) await switchChainAsync?.({ chainId: l1Chain.id })
      await sendTransactionAsync({
        chainId: l1Chain.id,
        to: env.optimismPortal,
        value: parseEther(depositEth || '0'),
        type: 'legacy',
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function withdrawNative() {
    setErr(null)
    try {
      if (!address) throw new Error('Connect wallet')
      if (chainId !== l2Chain.id) await switchChainAsync?.({ chainId: l2Chain.id })
      const gp = l2GasPrice ?? 1n
      const gasLimit = env.l2WithdrawGasLimit
      const value = withdrawEth ? parseEther(withdrawEth) : maxWithdrawWei
      if (value <= 0n) throw new Error('No L2 balance or amount too large for gas headroom')
      const minHeadroom = gasLimit * gp
      if (value > (l2Bal?.value ?? 0n) - minHeadroom) {
        throw new Error('Amount leaves insufficient RBTC for gas; use Max or reduce amount')
      }
      await writeContractAsync({
        chainId: l2Chain.id,
        address: env.l2StandardBridge,
        abi: l2StandardBridgeAbi,
        functionName: 'bridgeETHTo',
        args: [address, Number(env.minGasLimit), '0x'],
        value,
        gas: gasLimit,
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function approveAndDeposit(which: 'A' | 'B') {
    setErr(null)
    const l1Tok = which === 'A' ? env.l1TokenA : env.l1TokenB
    const l2Tok = which === 'A' ? env.l2TokenA : env.l2TokenB
    try {
      if (!address) throw new Error('Connect wallet')
      if (!l1BridgeOk) throw new Error('Set VITE_L1_STANDARD_BRIDGE in .env')
      if (chainId !== l1Chain.id) await switchChainAsync?.({ chainId: l1Chain.id })
      const amount = parseEther(erc20Amt || '0')
      await writeContractAsync({
        chainId: l1Chain.id,
        address: l1Tok,
        abi: erc20Abi,
        functionName: 'approve',
        args: [env.l1StandardBridge, amount],
      })
      await writeContractAsync({
        chainId: l1Chain.id,
        address: env.l1StandardBridge,
        abi: l1StandardBridgeAbi,
        functionName: 'depositERC20To',
        args: [l1Tok, l2Tok, address, amount, Number(env.minGasLimit), '0x'],
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function withdrawErc20(which: 'A' | 'B') {
    setErr(null)
    const l1Tok = which === 'A' ? env.l1TokenA : env.l1TokenB
    const l2Tok = which === 'A' ? env.l2TokenA : env.l2TokenB
    try {
      if (!address) throw new Error('Connect wallet')
      if (chainId !== l2Chain.id) await switchChainAsync?.({ chainId: l2Chain.id })
      const amount = parseEther(erc20Amt || '0')
      await writeContractAsync({
        chainId: l2Chain.id,
        address: env.l2StandardBridge,
        abi: l2StandardBridgeAbi,
        functionName: 'bridgeERC20To',
        args: [l2Tok, l1Tok, address, amount, Number(env.minGasLimit), '0x'],
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function addLiquidity() {
    setErr(null)
    resetWrite()
    try {
      if (!address || !swapOk || !pair) throw new Error('Configure swap + L2 token addresses in .env')
      if (chainId !== l2Chain.id) await switchChainAsync?.({ chainId: l2Chain.id })
      const a0 = parseEther(liq0)
      const a1 = parseEther(liq1)
      const { token0, token1 } = pair
      await writeContractAsync({
        chainId: l2Chain.id,
        address: token0,
        abi: erc20Abi,
        functionName: 'approve',
        args: [env.mockSwap, a0],
      })
      await writeContractAsync({
        chainId: l2Chain.id,
        address: token1,
        abi: erc20Abi,
        functionName: 'approve',
        args: [env.mockSwap, a1],
      })
      await writeContractAsync({
        chainId: l2Chain.id,
        address: env.mockSwap,
        abi: mockSwapAbi,
        functionName: 'addLiquidity',
        args: [a0, a1],
      })
    } catch (e: unknown) {
      resetWrite()
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function swap(dir: '0for1' | '1for0') {
    setErr(null)
    resetWrite()
    try {
      if (!address || !swapOk || !pair) throw new Error('Configure swap + L2 token addresses in .env')
      if (chainId !== l2Chain.id) await switchChainAsync?.({ chainId: l2Chain.id })
      const amountIn = parseEther(swapAmt || '0')
      const minOut = 0n
      const { token0, token1 } = pair
      if (dir === '0for1') {
        await writeContractAsync({
          chainId: l2Chain.id,
          address: token0,
          abi: erc20Abi,
          functionName: 'approve',
          args: [env.mockSwap, amountIn],
        })
        await writeContractAsync({
          chainId: l2Chain.id,
          address: env.mockSwap,
          abi: mockSwapAbi,
          functionName: 'swap0For1',
          args: [amountIn, minOut],
        })
      } else {
        await writeContractAsync({
          chainId: l2Chain.id,
          address: token1,
          abi: erc20Abi,
          functionName: 'approve',
          args: [env.mockSwap, amountIn],
        })
        await writeContractAsync({
          chainId: l2Chain.id,
          address: env.mockSwap,
          abi: mockSwapAbi,
          functionName: 'swap1For0',
          args: [amountIn, minOut],
        })
      }
    } catch (e: unknown) {
      resetWrite()
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <header className="header">
        <h1>dapp4roll</h1>
        <p className="muted">Bridge RBTC and ERC20 between Rootstock L1 and your OP Stack L2, then swap on L2.</p>
      </header>

      <div className="toolbar">
        {!isConnected ? (
          <button
            type="button"
            disabled={connectPending}
            onClick={() => connectors[0] && connect({ connector: connectors[0], chainId: l1Chain.id })}
          >
            {connectPending ? 'Connecting…' : 'Connect wallet'}
          </button>
        ) : (
          <>
            <span className="addr">{address}</span>
            <button type="button" onClick={() => disconnect()}>
              Disconnect
            </button>
          </>
        )}
      </div>

      {isConnected && (
        <div className="chains">
          <span className="pill">chain: {chainId}</span>
          <button type="button" onClick={() => switchChain?.({ chainId: l1Chain.id })}>
            Switch to L1 ({l1Chain.id})
          </button>
          <button type="button" onClick={() => switchChain?.({ chainId: l2Chain.id })}>
            Switch to L2 ({l2Chain.id})
          </button>
        </div>
      )}

      {isConnected && (
        <div className="balances muted">
          L1 RBTC: {l1BalError ? 'RPC error' : l1Bal ? formatEther(l1Bal.value) : '…'} · L2 RBTC:{' '}
          {l2BalError ? 'RPC error' : l2Bal ? formatEther(l2Bal.value) : '…'}
          {l2GasPrice && (
            <>
              {' '}
              · L2 gas price: {formatEther(l2GasPrice)} RBTC
            </>
          )}
          {maxWithdrawWei > 0n && (
            <>
              {' '}
              · max withdraw (gas headroom): {formatEther(maxWithdrawWei)} RBTC
            </>
          )}
        </div>
      )}

      {import.meta.env.DEV && (l1BalError || l2BalError) && (
        <p className="warn small">
          Balance reads use the Vite dev proxy (<code>/rpc/l1</code>, <code>/rpc/l2</code>). Restart{' '}
          <code>npm run dev</code> if balances stay empty.
        </p>
      )}

      {(writing || sendingNative || (writeHash && confirming)) && (
        <p className="muted">Transaction pending… (confirm in wallet; add liquidity needs 3 txs)</p>
      )}
      {confirmError && writeHash && (
        <p className="err">Transaction failed or receipt not found: {writeHash}</p>
      )}
      {confirmed && writeHash && <p className="ok">Included: {writeHash}</p>}
      {err && <p className="err">{err}</p>}

      <Section title="Native bridge (RBTC)">
        <p className="muted small">
          L1 → L2: legacy payable send to OptimismPortal <code>{env.optimismPortal}</code>. L2 → L1:{' '}
          <code>bridgeETHTo</code> on L2StandardBridge <code>{env.l2StandardBridge}</code>.
        </p>
        <div className="row">
          <label>
            Amount (L1 deposit)
            <input value={depositEth} onChange={(e) => setDepositEth(e.target.value)} />
          </label>
          <button type="button" disabled={!isConnected || sendingNative} onClick={() => void depositNative()}>
            Deposit on L1
          </button>
        </div>
        <div className="row">
          <label>
            Amount (L2 withdraw, empty = max minus gas)
            <input
              value={withdrawEth}
              onChange={(e) => setWithdrawEth(e.target.value)}
              placeholder={formatEther(maxWithdrawWei)}
            />
          </label>
          <button type="button" disabled={!isConnected || writing} onClick={() => void withdrawNative()}>
            Withdraw from L2
          </button>
        </div>
      </Section>

      <Section title="ERC20 via Standard Bridge">
        <p className="muted small">
          L1 bridge in use: <code>{env.l1StandardBridge}</code> (restart <code>npm run dev</code> after editing
          repo-root <code>.env</code>)
        </p>
        {l1BridgeIsImpl && (
          <p className="err">
            VITE_L1_STANDARD_BRIDGE is the bridge <strong>implementation</strong> (0x61525…). Use{' '}
            <strong>L1StandardBridgeProxy</strong> (e.g. 0xe8634487…), then restart the dev server.
          </p>
        )}
        {!l1BridgeOk && <p className="warn">Set VITE_L1_STANDARD_BRIDGE from your rollup (L1 Standard Bridge).</p>}
        {!tokensOk && <p className="warn">Set VITE_L1_TOKEN_A/B and VITE_L2_TOKEN_A/B after deploy scripts.</p>}
        <div className="row">
          <label>
            Amount
            <input value={erc20Amt} onChange={(e) => setErc20Amt(e.target.value)} />
          </label>
          <button type="button" disabled={!isConnected || !l1BridgeOk || l1BridgeIsImpl || !tokensOk || writing} onClick={() => void approveAndDeposit('A')}>
            Approve + deposit token A
          </button>
          <button type="button" disabled={!isConnected || !l1BridgeOk || l1BridgeIsImpl || !tokensOk || writing} onClick={() => void approveAndDeposit('B')}>
            Approve + deposit token B
          </button>
        </div>
        <div className="row">
          <button type="button" disabled={!isConnected || !tokensOk || writing} onClick={() => void withdrawErc20('A')}>
            Withdraw token A (L2 → L1)
          </button>
          <button type="button" disabled={!isConnected || !tokensOk || writing} onClick={() => void withdrawErc20('B')}>
            Withdraw token B (L2 → L1)
          </button>
        </div>
      </Section>

      <WithdrawComplete />

      <Section title="L2 swap (MockSwap)">
        {!swapOk && <p className="warn">Set VITE_MOCK_SWAP after DeployL2.</p>}
        {swapOk && !swapDeployed && (
          <p className="err">
            No contract code at <code>{env.mockSwap}</code> on L2 — chain may have been reset. Re-run{' '}
            <code>DeployL2</code>, update <code>VITE_MOCK_SWAP</code>, restart <code>npm run dev</code>, then add
            liquidity again.
          </p>
        )}
        {pair && (
          <p className="muted small">
            amount0 = {pair.token0 === env.l2TokenA ? 'Token A' : 'Token B'} · amount1 ={' '}
            {pair.token1 === env.l2TokenA ? 'Token A' : 'Token B'} (MockSwap sorts by address)
          </p>
        )}
        <p className="muted small">
          Reserves: r0={r0 ? formatEther(r0) : '—'}, r1={r1 ? formatEther(r1) : '—'}
          {!swapDeployed && ' (pool not deployed)'}
          {swapDeployed && reservesError && ' (RPC read failed — restart npm run dev)'}
        </p>
        <div className="row">
          <label>
            Liquidity amount0
            <input value={liq0} onChange={(e) => setLiq0(e.target.value)} />
          </label>
          <label>
            Liquidity amount1
            <input value={liq1} onChange={(e) => setLiq1(e.target.value)} />
          </label>
          <button type="button" disabled={!isConnected || !swapOk || !swapDeployed || writing} onClick={() => void addLiquidity()}>
            Add liquidity
          </button>
        </div>
        <div className="row">
          <label>
            Swap amount in
            <input value={swapAmt} onChange={(e) => setSwapAmt(e.target.value)} />
          </label>
          <button type="button" disabled={!isConnected || !swapOk || !swapDeployed || writing} onClick={() => void swap('0for1')}>
            Swap token0 → token1
          </button>
          <button type="button" disabled={!isConnected || !swapOk || !swapDeployed || writing} onClick={() => void swap('1for0')}>
            Swap token1 → token0
          </button>
        </div>
      </Section>

      <footer className="muted small">
        RPC L1 {env.l1Rpc} · L2 {env.l2Rpc}. Configure <code>.env</code> (loaded from repo root via Vite). Chains in
        wagmi: {wagmiConfig.chains.map((c) => c.id).join(', ')}.
      </footer>
    </div>
  )
}

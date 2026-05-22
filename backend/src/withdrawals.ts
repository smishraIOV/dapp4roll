import {
  encodeFunctionData,
  type Address,
  type Hash,
  type Hex,
} from 'viem'
import { getTransactionReceipt, readContract } from 'viem/actions'
import { buildProveWithdrawal, getWithdrawals } from 'viem/op-stack'
import { publicClientL1, publicClientL2 } from './clients.js'
import { appConfig, l1Chain, l2Chain } from './config.js'
import { portal2Abi } from './abis.js'
import { encodeResolveClaimTx, encodeResolveTx, readGameResolveState } from './disputeGame.js'
import { minL1FinalizeGas } from './minL1FinalizeGas.js'
import { getWithdrawalStatusFromReceipt } from './withdrawalStatus.js'
import { waitToProve } from './waitToProve.js'
import { buildWithdrawalTiming } from './withdrawalTiming.js'

export async function fetchL2WithdrawalReceipt(l2TxHash: Hash) {
  const receipt = await getTransactionReceipt(publicClientL2, { hash: l2TxHash })
  if (receipt.status !== 'success') {
    throw new Error(`L2 withdrawal tx reverted (block ${receipt.blockNumber})`)
  }
  const withdrawals = getWithdrawals(receipt)
  if (withdrawals.length === 0) {
    throw new Error('No MessagePassed withdrawal in L2 receipt')
  }
  return { receipt, withdrawal: withdrawals[0]! }
}

export async function getWithdrawalStatusFor(
  l2TxHash: Hash,
  proofSubmitter: Address,
) {
  const { receipt, withdrawal } = await fetchL2WithdrawalReceipt(l2TxHash)

  const status = await getWithdrawalStatusFromReceipt(receipt, proofSubmitter)

  let disputeGameAddress: Address | null = null
  let gameResolve = null as Awaited<ReturnType<typeof readGameResolveState>> | null
  let provenAt: number | null = null

  if (status !== 'waiting-to-prove' && status !== 'ready-to-prove') {
    try {
      const proven = (await readContract(publicClientL1, {
        address: appConfig.portal,
        abi: portal2Abi,
        functionName: 'provenWithdrawals',
        args: [withdrawal.withdrawalHash, proofSubmitter],
      })) as readonly [Address, bigint]
      const [gameAddr, provenTs] = proven
      if (provenTs > 0n) {
        provenAt = Number(provenTs)
        disputeGameAddress = gameAddr
      }
      if (disputeGameAddress && disputeGameAddress !== '0x0000000000000000000000000000000000000000') {
        gameResolve = await readGameResolveState(disputeGameAddress)
      }
    } catch {
      /* not proven yet */
    }
  }

  const timing = await buildWithdrawalTiming({
    status,
    provenAt,
    disputeGameAddress,
    gameResolve,
  })

  return {
    l2TxHash,
    l2BlockNumber: receipt.blockNumber.toString(),
    withdrawalHash: withdrawal.withdrawalHash,
    proofSubmitter,
    status,
    disputeGameAddress,
    gameResolve,
    needsResolveClaim: gameResolve?.needsResolveClaim ?? false,
    needsResolve: gameResolve?.needsResolve ?? false,
    timing,
  }
}

export async function buildProveTxRequest(l2TxHash: Hash, proofSubmitter: Address) {
  const { receipt } = await fetchL2WithdrawalReceipt(l2TxHash)

  const { game, withdrawal } = await waitToProve({
    receipt,
    pollingInterval: 5_000,
  })

  const proveArgs = await buildProveWithdrawal(publicClientL2, {
    account: proofSubmitter,
    chain: l2Chain,
    game,
    withdrawal,
  })

  const w = proveArgs.withdrawal
  const withdrawalTx = {
    nonce: w.nonce,
    sender: w.sender,
    target: w.target,
    value: w.value,
    gasLimit: w.gasLimit,
    data: w.data,
  }
  const data = encodeFunctionData({
    abi: portal2Abi,
    functionName: 'proveWithdrawalTransaction',
    args: [
      withdrawalTx,
      proveArgs.l2OutputIndex,
      proveArgs.outputRootProof,
      proveArgs.withdrawalProof,
    ],
  })

  return {
    step: 'prove' as const,
    chainId: l1Chain.id,
    to: appConfig.portal,
    data,
    value: '0',
    gas: '500000',
    proveArgs,
  }
}

export async function buildResolveClaimTxRequest(l2TxHash: Hash, proofSubmitter: Address) {
  const st = await getWithdrawalStatusFor(l2TxHash, proofSubmitter)
  if (!st.disputeGameAddress) {
    throw new Error('Withdrawal not proven yet; run prove on L1 first')
  }
  const claimIndex = st.gameResolve?.nextResolveClaimIndex ?? 0
  const tx = encodeResolveClaimTx(st.disputeGameAddress, claimIndex)
  return { step: 'resolveClaim' as const, chainId: l1Chain.id, ...tx, value: tx.value.toString(), gas: tx.gas.toString() }
}

export async function buildResolveTxRequest(l2TxHash: Hash, proofSubmitter: Address) {
  const st = await getWithdrawalStatusFor(l2TxHash, proofSubmitter)
  if (!st.disputeGameAddress) {
    throw new Error('Withdrawal not proven yet')
  }
  const tx = encodeResolveTx(st.disputeGameAddress)
  return { step: 'resolve' as const, chainId: l1Chain.id, ...tx, value: tx.value.toString(), gas: tx.gas.toString() }
}

export async function buildFinalizeTxRequest(l2TxHash: Hash, proofSubmitter: Address) {
  const { withdrawal } = await fetchL2WithdrawalReceipt(l2TxHash)
  const gas = minL1FinalizeGas(withdrawal.gasLimit)

  const { withdrawalHash: _finWh, ...withdrawalTx } = withdrawal
  const data = encodeFunctionData({
    abi: portal2Abi,
    functionName: 'finalizeWithdrawalTransactionExternalProof',
    args: [withdrawalTx, proofSubmitter],
  })

  return {
    step: 'finalize' as const,
    chainId: l1Chain.id,
    to: appConfig.portal,
    data,
    value: '0',
    gas: gas.toString(),
    withdrawal,
    proofSubmitter,
  }
}

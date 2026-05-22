import type { TransactionReceipt } from 'viem'
import { getWithdrawals } from 'viem/op-stack'
import { publicClientL1 } from './clients.js'
import { getDisputeGame, getDisputeGames, GameNotFoundError } from './disputeGames.js'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function getTimeToNextGameSeconds(l2BlockNumber: bigint): Promise<number> {
  const games = await getDisputeGames({ limit: 10 })
  if (games.length === 0) return 0
  const latest = games[0]!
  if (latest.l2BlockNumber > l2BlockNumber) return 0
  const intervalBuffer = 1.1
  const deltas = games
    .map((g, i) =>
      i === games.length - 1
        ? null
        : [games[i + 1]!.timestamp - g.timestamp, games[i + 1]!.l2BlockNumber - g.l2BlockNumber],
    )
    .filter(Boolean) as [bigint, bigint][]
  const interval =
    deltas.length > 0
      ? Math.ceil(deltas.reduce((a, [b]) => Number(a) - Number(b), 0) / deltas.length)
      : 0
  const blockInterval =
    deltas.length > 0
      ? Math.ceil(deltas.reduce((a, [, b]) => Number(a) - Number(b), 0) / deltas.length)
      : 0
  if (interval === 0 || blockInterval === 0) return 0
  const blocksUntil = Number(l2BlockNumber - latest.l2BlockNumber)
  return Math.max(0, Math.ceil((blocksUntil / blockInterval) * interval * intervalBuffer))
}

/** Poll until a dispute game exists for the withdrawal L2 block (no Multicall3). */
export async function waitToProve(options: {
  receipt: TransactionReceipt
  gameLimit?: number
  pollingInterval?: number
}) {
  const { receipt, gameLimit = 100, pollingInterval = publicClientL1.pollingInterval ?? 5_000 } =
    options

  const withdrawals = getWithdrawals(receipt)
  const withdrawal = withdrawals[0]
  if (!withdrawal) {
    throw new Error(`No MessagePassed withdrawal in L2 receipt ${receipt.transactionHash}`)
  }

  let seconds = await getTimeToNextGameSeconds(receipt.blockNumber)
  if (seconds > 0) await sleep(seconds * 1000)

  while (true) {
    try {
      const game = await getDisputeGame(receipt.blockNumber, {
        limit: gameLimit,
        strategy: 'random',
      })
      return {
        game,
        output: {
          l2BlockNumber: game.l2BlockNumber,
          outputIndex: game.index,
          outputRoot: game.rootClaim,
          timestamp: game.timestamp,
        },
        withdrawal,
      }
    } catch (e) {
      if (!(e instanceof GameNotFoundError)) throw e
      await sleep(pollingInterval)
    }
  }
}

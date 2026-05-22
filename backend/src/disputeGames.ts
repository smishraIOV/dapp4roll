import type { Address, Hex } from 'viem'
import { readContract } from 'viem/actions'
import { publicClientL1 } from './clients.js'
import { appConfig } from './config.js'
import { disputeGameAbi, disputeGameFactoryAbi, portal2Abi } from './abis.js'

export type DisputeGame = {
  index: bigint
  metadata: Hex
  timestamp: bigint
  rootClaim: Hex
  extraData: Hex
  l2BlockNumber: bigint
}

export class GameNotFoundError extends Error {
  name = 'GameNotFoundError'
  constructor() {
    super('Dispute game not found.')
  }
}

function gameAddressFromMetadata(metadata: Hex): Address {
  return `0x${metadata.slice(26)}` as Address
}

/** Same as viem `getGames`, but uses sequential `readContract` (no Multicall3). */
export async function getDisputeGames(options?: {
  l2BlockNumber?: bigint
  limit?: number
}): Promise<DisputeGame[]> {
  const { l2BlockNumber, limit = 100 } = options ?? {}
  const portal = appConfig.portal
  const factory = appConfig.disputeGameFactory

  const [gameCount, gameType] = await Promise.all([
    readContract(publicClientL1, {
      abi: disputeGameFactoryAbi,
      address: factory,
      functionName: 'gameCount',
    }),
    readContract(publicClientL1, {
      abi: portal2Abi,
      address: portal,
      functionName: 'respectedGameType',
    }),
  ])

  if (gameCount === 0n) return []

  const rawGames = (await readContract(publicClientL1, {
    abi: disputeGameFactoryAbi,
    address: factory,
    functionName: 'findLatestGames',
    args: [
      gameType,
      BigInt(Math.max(0, Number(gameCount - 1n))),
      BigInt(Math.min(limit, Number(gameCount))),
    ],
  })) as Omit<DisputeGame, 'l2BlockNumber'>[]

  const games: DisputeGame[] = []
  for (const game of rawGames) {
    const l2Seq = await readContract(publicClientL1, {
      abi: disputeGameAbi,
      address: gameAddressFromMetadata(game.metadata),
      functionName: 'l2SequenceNumber',
    })
    if (!l2BlockNumber || l2Seq > l2BlockNumber) {
      games.push({ ...game, l2BlockNumber: l2Seq })
    }
  }
  return games
}

/** Latest dispute game with `l2BlockNumber` greater than the given L2 block. */
export async function getDisputeGame(
  l2BlockNumber: bigint,
  options?: { limit?: number; strategy?: 'latest' | 'random' },
): Promise<DisputeGame> {
  const games = await getDisputeGames({
    l2BlockNumber,
    limit: options?.limit ?? 100,
  })
  const game =
    options?.strategy === 'random'
      ? games[Math.floor(Math.random() * games.length)]
      : games[0]
  if (!game) throw new GameNotFoundError()
  return game
}

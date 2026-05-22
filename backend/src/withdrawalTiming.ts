import type { Address } from 'viem'
import { getBlock, readContract } from 'viem/actions'
import { publicClientL1 } from './clients.js'
import { appConfig } from './config.js'
import { faultDisputeGameAbi, portal2Abi } from './abis.js'
import type { GameResolveState } from './disputeGame.js'
import type { WithdrawalStatusResult } from './withdrawalStatus.js'

export type TimingStage = {
  id: string
  label: string
  /** Configured delay on L1 (seconds), if on-chain. */
  configSeconds: number | null
  /** Unix seconds when this gate opens (estimate). */
  eligibleAt: number | null
  /** Seconds until eligibleAt; 0 if already eligible. */
  remainingSeconds: number | null
  state: 'done' | 'active' | 'waiting' | 'n/a'
  note: string
}

export type WithdrawalTiming = {
  l1Timestamp: number
  portal: {
    address: Address
    proofMaturityDelaySeconds: number
    disputeGameFinalityDelaySeconds: number
  }
  cast: {
    proofMaturityDelay: string
    disputeGameFinalityDelay: string
    maxClockDuration: string
    challengerDuration: string
    resolvedAt: string
  }
  stages: TimingStage[]
}

function fmtRemaining(sec: number | null): string {
  if (sec === null) return '—'
  if (sec <= 0) return 'now'
  if (sec < 120) return `~${sec}s`
  return `~${Math.ceil(sec / 60)}m`
}

function stageState(
  done: boolean,
  active: boolean,
): TimingStage['state'] {
  if (done) return 'done'
  if (active) return 'active'
  return 'waiting'
}

export async function readPortalTimingConfig(): Promise<{
  l1Timestamp: number
  proofMaturityDelaySeconds: number
  disputeGameFinalityDelaySeconds: number
}> {
  const [block, proofMaturityDelaySeconds, disputeGameFinalityDelaySeconds] =
    await Promise.all([
      getBlock(publicClientL1, { blockTag: 'latest' }),
      readContract(publicClientL1, {
        address: appConfig.portal,
        abi: portal2Abi,
        functionName: 'proofMaturityDelaySeconds',
      }),
      readContract(publicClientL1, {
        address: appConfig.portal,
        abi: portal2Abi,
        functionName: 'disputeGameFinalityDelaySeconds',
      }),
    ])
  return {
    l1Timestamp: Number(block.timestamp),
    proofMaturityDelaySeconds: Number(proofMaturityDelaySeconds),
    disputeGameFinalityDelaySeconds: Number(disputeGameFinalityDelaySeconds),
  }
}

async function readGameClock(gameAddress: Address) {
  const [maxClockDuration, challengerDuration, resolvedAt] = await Promise.all([
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'maxClockDuration',
    }),
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'getChallengerDuration',
      args: [0n],
    }).catch(() => 0n),
    readContract(publicClientL1, {
      address: gameAddress,
      abi: faultDisputeGameAbi,
      functionName: 'resolvedAt',
    }).catch(() => 0n),
  ])
  return {
    maxClockDuration: Number(maxClockDuration),
    challengerDuration: Number(challengerDuration),
    resolvedAt: Number(resolvedAt),
  }
}

export async function buildWithdrawalTiming(opts: {
  status: WithdrawalStatusResult
  provenAt: number | null
  disputeGameAddress: Address | null
  gameResolve: GameResolveState | null
}): Promise<WithdrawalTiming> {
  const { status, provenAt, disputeGameAddress, gameResolve } = opts
  const portalCfg = await readPortalTimingConfig()
  const now = portalCfg.l1Timestamp

  let gameClock: Awaited<ReturnType<typeof readGameClock>> | null = null
  if (disputeGameAddress) {
    gameClock = await readGameClock(disputeGameAddress)
  }

  const proofEligibleAt =
    provenAt !== null
      ? provenAt + portalCfg.proofMaturityDelaySeconds
      : null
  const gameFinalityEligibleAt =
    gameClock && gameClock.resolvedAt > 0
      ? gameClock.resolvedAt + portalCfg.disputeGameFinalityDelaySeconds
      : null

  const finalizeEligibleAt =
    proofEligibleAt !== null && gameFinalityEligibleAt !== null
      ? Math.max(proofEligibleAt, gameFinalityEligibleAt)
      : proofEligibleAt ?? gameFinalityEligibleAt

  const resolveClaimRemaining =
    gameClock && gameResolve?.needsResolveClaim
      ? Math.max(0, gameClock.maxClockDuration - gameClock.challengerDuration)
      : null

  const stages: TimingStage[] = [
    {
      id: 'dispute-game',
      label: 'Dispute game (batcher + proposer)',
      configSeconds: null,
      eligibleAt: null,
      remainingSeconds: null,
      state: stageState(
        status !== 'waiting-to-prove',
        status === 'waiting-to-prove',
      ),
      note: 'No fixed delay; needs an L1 game covering your L2 withdrawal block.',
    },
    {
      id: 'prove',
      label: 'Prove on L1',
      configSeconds: 0,
      eligibleAt: null,
      remainingSeconds: status === 'ready-to-prove' ? 0 : null,
      state: stageState(
        status !== 'waiting-to-prove' && status !== 'ready-to-prove',
        status === 'ready-to-prove',
      ),
      note: 'Wallet tx when status is ready-to-prove.',
    },
    {
      id: 'resolve-claim',
      label: 'Resolve claim (2a)',
      configSeconds: gameClock?.maxClockDuration ?? null,
      eligibleAt: null,
      remainingSeconds: resolveClaimRemaining,
      state:
        status === 'waiting-to-prove' || status === 'ready-to-prove'
          ? 'n/a'
          : gameResolve?.needsResolveClaim
            ? 'active'
            : gameResolve?.isStub
              ? 'n/a'
              : 'done',
      note:
        gameClock && gameResolve?.needsResolveClaim
          ? `Clock ${gameClock.challengerDuration}s / ${gameClock.maxClockDuration}s on root claim.`
          : 'PermissionedDisputeGame v2.x; stub games skip this step.',
    },
    {
      id: 'resolve-game',
      label: 'Resolve game (2b)',
      configSeconds: null,
      eligibleAt: null,
      remainingSeconds: null,
      state: stageState(
        Boolean(gameResolve && gameResolve.status !== 0),
        Boolean(gameResolve?.needsResolve),
      ),
      note: 'Wallet tx after root claim is resolved.',
    },
    {
      id: 'proof-maturity',
      label: 'Proof maturity (portal)',
      configSeconds: portalCfg.proofMaturityDelaySeconds,
      eligibleAt: proofEligibleAt,
      remainingSeconds:
        proofEligibleAt !== null ? Math.max(0, proofEligibleAt - now) : null,
      state: stageState(
        proofEligibleAt !== null && now >= proofEligibleAt,
        provenAt !== null && proofEligibleAt !== null && now < proofEligibleAt,
      ),
      note: 'After prove; counted from provenWithdrawals timestamp.',
    },
    {
      id: 'game-finality',
      label: 'Game finality (portal)',
      configSeconds: portalCfg.disputeGameFinalityDelaySeconds,
      eligibleAt: gameFinalityEligibleAt,
      remainingSeconds:
        gameFinalityEligibleAt !== null
          ? Math.max(0, gameFinalityEligibleAt - now)
          : null,
      state: stageState(
        gameFinalityEligibleAt !== null && now >= gameFinalityEligibleAt,
        gameFinalityEligibleAt !== null && now < gameFinalityEligibleAt,
      ),
      note: 'After resolve(); counted from game resolvedAt.',
    },
    {
      id: 'finalize',
      label: 'Finalize on L1 (3)',
      configSeconds: null,
      eligibleAt: finalizeEligibleAt,
      remainingSeconds:
        finalizeEligibleAt !== null
          ? Math.max(0, finalizeEligibleAt - now)
          : null,
      state: stageState(status === 'finalized', status === 'ready-to-finalize'),
      note: 'Requires proof maturity and game finality (and valid root claim).',
    },
  ]

  const portal = appConfig.portal
  const game = disputeGameAddress ?? '<game-address>'

  return {
    l1Timestamp: now,
    portal: {
      address: portal,
      proofMaturityDelaySeconds: portalCfg.proofMaturityDelaySeconds,
      disputeGameFinalityDelaySeconds: portalCfg.disputeGameFinalityDelaySeconds,
    },
    cast: {
      proofMaturityDelay: `cast call ${portal} "proofMaturityDelaySeconds()(uint256)" --rpc-url <l1>`,
      disputeGameFinalityDelay: `cast call ${portal} "disputeGameFinalityDelaySeconds()(uint256)" --rpc-url <l1>`,
      maxClockDuration: `cast call ${game} "maxClockDuration()(uint64)" --rpc-url <l1>`,
      challengerDuration: `cast call ${game} "getChallengerDuration(uint256)(uint64)" 0 --rpc-url <l1>`,
      resolvedAt: `cast call ${game} "resolvedAt()(uint64)" --rpc-url <l1>`,
    },
    stages: stages.map((s) => ({
      ...s,
      note:
        s.remainingSeconds !== null && s.state === 'waiting'
          ? `${s.note} Est. ${fmtRemaining(s.remainingSeconds)}.`
          : s.note,
    })),
  }
}

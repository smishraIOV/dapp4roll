/** Minimal Portal2 + dispute game ABIs (subset of optimism bedrock). */

const withdrawalTuple = {
  components: [
    { name: 'nonce', type: 'uint256' },
    { name: 'sender', type: 'address' },
    { name: 'target', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'gasLimit', type: 'uint256' },
    { name: 'data', type: 'bytes' },
  ],
  internalType: 'struct Types.WithdrawalTransaction',
  type: 'tuple',
} as const

const outputRootProofTuple = {
  components: [
    { name: 'version', type: 'bytes32' },
    { name: 'stateRoot', type: 'bytes32' },
    { name: 'messagePasserStorageRoot', type: 'bytes32' },
    { name: 'latestBlockhash', type: 'bytes32' },
  ],
  internalType: 'struct Types.OutputRootProof',
  type: 'tuple',
} as const

export const portal2Abi = [
  {
    inputs: [
      withdrawalTuple,
      { name: '_disputeGameIndex', type: 'uint256' },
      outputRootProofTuple,
      { name: '_withdrawalProof', type: 'bytes[]' },
    ],
    name: 'proveWithdrawalTransaction',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      { name: '', type: 'bytes32' },
      { name: '', type: 'address' },
    ],
    name: 'provenWithdrawals',
    outputs: [
      { name: 'disputeGameProxy', type: 'address' },
      { name: 'timestamp', type: 'uint64' },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [withdrawalTuple, { name: '_proofSubmitter', type: 'address' }],
    name: 'finalizeWithdrawalTransactionExternalProof',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'respectedGameType',
    outputs: [{ name: '', type: 'uint32' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: '', type: 'bytes32' }],
    name: 'numProofSubmitters',
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: '', type: 'bytes32' }, { name: '', type: 'uint256' }],
    name: 'proofSubmitters',
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: '', type: 'bytes32' }, { name: '', type: 'address' }],
    name: 'checkWithdrawal',
    outputs: [],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: '', type: 'bytes32' }],
    name: 'finalizedWithdrawals',
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'anchorStateRegistry',
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'proofMaturityDelaySeconds',
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'disputeGameFinalityDelaySeconds',
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

export const disputeGameAbi = [
  {
    type: 'function',
    name: 'l2SequenceNumber',
    inputs: [],
    outputs: [{ name: 'l2SequenceNumber_', type: 'uint256' }],
    stateMutability: 'pure',
  },
] as const

const gameSearchResult = {
  components: [
    { name: 'index', type: 'uint256' },
    { name: 'metadata', type: 'bytes32' },
    { name: 'timestamp', type: 'uint64' },
    { name: 'rootClaim', type: 'bytes32' },
    { name: 'extraData', type: 'bytes' },
  ],
  type: 'tuple',
} as const

export const disputeGameFactoryAbi = [
  {
    type: 'function',
    name: 'gameCount',
    inputs: [],
    outputs: [{ name: 'gameCount_', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'findLatestGames',
    inputs: [
      { name: '_gameType', type: 'uint32' },
      { name: '_start', type: 'uint256' },
      { name: '_n', type: 'uint256' },
    ],
    outputs: [{ name: 'games_', type: 'tuple[]', components: gameSearchResult.components }],
    stateMutability: 'view',
  },
] as const

export const anchorStateRegistryAbi = [
  {
    type: 'function',
    name: 'isGameProper',
    inputs: [{ name: '_game', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isGameRespected',
    inputs: [{ name: '_game', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isGameFinalized',
    inputs: [{ name: '_game', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
] as const

export const faultDisputeGameAbi = [
  {
    inputs: [
      { name: '_claimIndex', type: 'uint256' },
      { name: '_numToResolve', type: 'uint256' },
    ],
    name: 'resolveClaim',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'resolve',
    outputs: [{ name: 'status_', type: 'uint8' }],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'status',
    outputs: [{ name: '', type: 'uint8' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'version',
    outputs: [{ name: '', type: 'string' }],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [{ name: '_claimIndex', type: 'uint256' }],
    name: 'getChallengerDuration',
    outputs: [{ name: 'duration_', type: 'uint64' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: '', type: 'uint256' }],
    name: 'resolvedSubgames',
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'maxClockDuration',
    outputs: [{ name: '', type: 'uint64' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'resolvedAt',
    outputs: [{ name: '', type: 'uint64' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const

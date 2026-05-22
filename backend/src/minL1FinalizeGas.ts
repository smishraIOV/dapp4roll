/** Mirrors rollup cmd/withdraw-l1 minL1FinalizeGas (SafeCall 63/64 rule). */
export function minL1FinalizeGas(withdrawalGasLimit: bigint): bigint {
  if (withdrawalGasLimit <= 0n) return 2_000_000n
  const min = (withdrawalGasLimit * 64n) / 63n + 200_000n
  if (min < 2_000_000n) return 2_000_000n
  return min
}

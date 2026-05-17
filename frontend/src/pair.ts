import type { Address } from 'viem'

/** MockSwap sorts tokens by address (token0 < token1). */
export function sortedPairTokens(tokenA: Address, tokenB: Address): { token0: Address; token1: Address } {
  return tokenA.toLowerCase() < tokenB.toLowerCase()
    ? { token0: tokenA, token1: tokenB }
    : { token0: tokenB, token1: tokenA }
}

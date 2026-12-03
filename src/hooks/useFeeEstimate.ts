import { useQuery } from '@tanstack/react-query'
import { encodeFunctionData, erc20Abi } from 'viem'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc } from '@/onchain-money'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/arc'
import { publicClient } from '@/lib/client'

/** Used only to size the MAX reserve when the node cannot estimate gas for this account. */
const FALLBACK_GAS = 100_000n

export interface FeeEstimate {
  /** Expected fee in the 18-decimal gas view, or null when the node could not estimate gas. */
  estimated: bigint | null
  /** Conservative fee in the 6-decimal USDC view, rounded up. Used to keep MAX payable. */
  reserveUsdc: bigint
  estimatedUsdcFixed: string | null
}

/**
 * Estimates the network fee for a USDC transfer. Gas on Arc is paid in USDC, so the fee has to
 * be reserved out of the same balance that is being sent.
 */
export function useFeeEstimate(from: `0x${string}` | undefined, to: `0x${string}` | undefined) {
  const recipient = to ?? from
  return useQuery<FeeEstimate>({
    queryKey: ['fee-estimate', from, recipient],
    enabled: Boolean(from && recipient),
    staleTime: 20_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [gasPrice, fees] = await Promise.all([publicClient.getGasPrice(), publicClient.estimateFeesPerGas()])
      let gas: bigint | null = null
      try {
        gas = await publicClient.estimateGas({
          account: from,
          to: USDC_ADDRESS,
          data: encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [recipient as `0x${string}`, 1n] }),
        })
      } catch {
        gas = null
      }
      const maxFee = fees.maxFeePerGas ?? gasPrice
      const reserveGasView = (gas ?? FALLBACK_GAS) * maxFee * 12n / 10n
      const reserveUsdc =
        gasTokenToUsdc(ARC_CHAIN_ID, Amount.fromRaw(reserveGasView, gasTokenDecimalsFor(ARC_CHAIN_ID)), 'trunc').raw + 1n
      const estimated = gas === null ? null : gas * gasPrice
      return {
        estimated,
        reserveUsdc,
        estimatedUsdcFixed:
          estimated === null ? null : Amount.fromRaw(estimated, gasTokenDecimalsFor(ARC_CHAIN_ID)).toFixed(6),
      }
    },
  })
}

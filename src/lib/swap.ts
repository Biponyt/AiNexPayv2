import type { EIP1193Provider } from 'viem'
import { USDC_ADDRESS } from './arc'

/** Swap pairs offered on Arc Testnet. Both are 6-decimal ERC-20 stablecoins. */
export type SwapToken = 'USDC' | 'EURC'

export const SWAP_CHAIN = 'Arc_Testnet' as const

/** EURC contract on Arc Testnet, supplied through the environment. */
export const EURC_ADDRESS = import.meta.env.VITE_EURC_ADDRESS_ARC_TESTNET as `0x${string}` | undefined

export interface SwapTokenInfo {
  symbol: SwapToken
  name: string
  address: `0x${string}` | undefined
  decimals: 6
}

export const SWAP_TOKENS: Record<SwapToken, SwapTokenInfo> = {
  USDC: { symbol: 'USDC', name: 'USD Coin', address: USDC_ADDRESS, decimals: 6 },
  EURC: { symbol: 'EURC', name: 'Euro Coin', address: EURC_ADDRESS, decimals: 6 },
}

export const otherToken = (token: SwapToken): SwapToken => (token === 'USDC' ? 'EURC' : 'USDC')

/**
 * USDC pays gas on Arc, so swapping the whole USDC balance would leave nothing for fees.
 * MAX keeps this much back (raw 6-decimal units = 0.05 USDC) for the approval and swap transactions.
 */
export const USDC_GAS_BUFFER_RAW = 50_000n

let kitPromise: Promise<InstanceType<typeof import('@circle-fin/app-kit').AppKit>> | undefined

/** App Kit is loaded on demand so the other pages stay light. */
export function getKit() {
  kitPromise ??= import('@circle-fin/app-kit').then((m) => new m.AppKit())
  return kitPromise
}

export async function buildAdapter(provider: unknown) {
  const { createViemAdapterFromProvider } = await import('@circle-fin/adapter-viem-v2')
  return createViemAdapterFromProvider({ provider: provider as EIP1193Provider })
}

/** Truncates a decimal string to 6 fraction digits and returns the raw integer. No floats involved. */
export function toRaw6(value: string): bigint {
  const [whole = '0', fraction = ''] = value.trim().split('.')
  const digits = `${whole === '' ? '0' : whole}${fraction.slice(0, 6).padEnd(6, '0')}`
  return /^\d+$/.test(digits) ? BigInt(digits) : 0n
}

/** Output per 1 unit of input, with 4 decimals, using integer math. */
export function rateString(amountIn: string, amountOut: string): string | null {
  const inRaw = toRaw6(amountIn)
  const outRaw = toRaw6(amountOut)
  if (inRaw <= 0n) return null
  const scaled = (outRaw * 10_000n) / inRaw
  const whole = scaled / 10_000n
  const frac = (scaled % 10_000n).toString().padStart(4, '0')
  return `${whole}.${frac}`
}

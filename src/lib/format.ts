import { Amount } from '@/onchain-money'
import { USDC_DECIMALS_ARC } from './arc'

export const shortAddress = (address: string, lead = 6, tail = 4) =>
  address.length <= lead + tail + 2 ? address : `${address.slice(0, lead)}…${address.slice(-tail)}`

export const shortHash = (hash: string) => shortAddress(hash, 10, 8)

function group(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Formats a raw 6-decimal USDC amount with thousands separators. Pure bigint math, no floats. */
export function formatUsdcDisplay(raw: bigint, minFraction = 2, maxFraction = 6): string {
  const full = Amount.fromRaw(raw, USDC_DECIMALS_ARC).toFixed(USDC_DECIMALS_ARC)
  const [whole, fraction = ''] = full.split('.')
  let trimmed = fraction.slice(0, maxFraction)
  while (trimmed.length > minFraction && trimmed.endsWith('0')) trimmed = trimmed.slice(0, -1)
  return `${group(whole)}${trimmed ? `.${trimmed}` : ''}`
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatRelative(ms: number): string {
  const diff = Math.max(0, Date.now() - ms)
  const s = Math.floor(diff / 1000)
  if (s < 45) return 'Just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${Math.max(1, m)}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

interface ErrorLike {
  code?: number | string
  message?: string
  shortMessage?: string
  cause?: unknown
  name?: string
}

function collect(error: unknown): string {
  const parts: string[] = []
  let current: unknown = error
  for (let i = 0; i < 5 && current; i++) {
    const e = current as ErrorLike
    if (e.message) parts.push(e.message)
    if (e.shortMessage) parts.push(e.shortMessage)
    current = e.cause
  }
  return parts.join(' ').toLowerCase()
}

export function isUserRejection(error: unknown): boolean {
  let current: unknown = error
  for (let i = 0; i < 5 && current; i++) {
    const e = current as ErrorLike
    if (e.code === 4001 || e.code === 'ACTION_REJECTED') return true
    if (e.name === 'UserRejectedRequestError') return true
    current = e.cause
  }
  const text = collect(error)
  return text.includes('user rejected') || text.includes('user denied') || text.includes('rejected the request')
}

/** Turns wallet / RPC errors into short, human sentences. */
export function parseOnchainError(error: unknown): string {
  if (isUserRejection(error)) return 'Transaction cancelled in your wallet.'
  const text = collect(error)
  if (text.includes('insufficient funds') || text.includes('exceeds balance') || text.includes('transfer amount exceeds')) {
    return 'Insufficient USDC to cover this payment and the network fee.'
  }
  if (text.includes('reverted')) return 'The transaction was reverted by the network.'
  if (text.includes('chain') && text.includes('mismatch')) return 'Your wallet is on the wrong network. Switch to Arc Testnet.'
  if (
    text.includes('network') ||
    text.includes('timeout') ||
    text.includes('timed out') ||
    text.includes('failed to fetch') ||
    text.includes('http request failed')
  ) {
    return 'Network issue. Check your connection and try again.'
  }
  return 'Something went wrong. Please try again.'
}

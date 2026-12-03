import { useSyncExternalStore } from 'react'
import { ARC_CHAIN_ID } from './arc'

export type TxStatus = 'pending' | 'confirmed' | 'failed'

/** A USDC transfer this browser submitted. Amount is the raw 6-decimal integer as a string. */
export interface LocalTx {
  hash: `0x${string}`
  from: `0x${string}`
  to: `0x${string}`
  amount: string
  status: TxStatus
  /** Submission time, ms since epoch. */
  timestamp: number
  chainId: number
  blockNumber?: string
  note?: string
}

const KEY = 'ainexpayx:txs:v1'
const MAX_RECORDS = 200

function load(): LocalTx[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (t): t is LocalTx =>
        !!t &&
        typeof t === 'object' &&
        typeof (t as LocalTx).hash === 'string' &&
        typeof (t as LocalTx).amount === 'string' &&
        typeof (t as LocalTx).timestamp === 'number',
    )
  } catch {
    return []
  }
}

let snapshot: LocalTx[] = typeof window === 'undefined' ? [] : load()
const listeners = new Set<() => void>()

function commit(next: LocalTx[]) {
  snapshot = next.slice(0, MAX_RECORDS)
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot))
  } catch {
    // Storage full or blocked: keep the in-memory copy for this session.
  }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      snapshot = load()
      listeners.forEach((l) => l())
    }
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => snapshot

export function useLocalTxs(): LocalTx[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function getLocalTxs(): LocalTx[] {
  return snapshot
}

export function addLocalTx(tx: Omit<LocalTx, 'chainId'>) {
  if (snapshot.some((t) => t.hash.toLowerCase() === tx.hash.toLowerCase())) return
  commit([{ ...tx, chainId: ARC_CHAIN_ID }, ...snapshot])
}

export function updateLocalTx(hash: string, patch: Partial<LocalTx>) {
  commit(snapshot.map((t) => (t.hash.toLowerCase() === hash.toLowerCase() ? { ...t, ...patch } : t)))
}

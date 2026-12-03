import { useSyncExternalStore } from 'react'
import type { BridgeChainKey } from './bridge'

/** A CCTP transfer started from this browser. Persisted so an interrupted transfer can be completed later. */
export interface BridgeRecord {
  /** The burn transaction hash on the source chain (unique per transfer). */
  burnTx: `0x${string}`
  account: `0x${string}`
  from: BridgeChainKey
  to: BridgeChainKey
  /** Human-readable USDC amount as entered. */
  amount: string
  mode: 'native' | 'forwarder'
  status: 'pending' | 'completed'
  createdAt: number
  mintTx?: string
  note?: string
}

const KEY = 'ainexpayx:bridge:v1'
const MAX_RECORDS = 50

function load(): BridgeRecord[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((r): r is BridgeRecord => !!r && typeof r === 'object' && typeof (r as BridgeRecord).burnTx === 'string')
      : []
  } catch {
    return []
  }
}

let snapshot: BridgeRecord[] = typeof window === 'undefined' ? [] : load()
const listeners = new Set<() => void>()

function commit(next: BridgeRecord[]) {
  snapshot = next.slice(0, MAX_RECORDS)
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot))
  } catch {
    // Storage unavailable: keep the in-memory copy for this session.
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const getSnapshot = () => snapshot

export const useBridgeRecords = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

export function addBridgeRecord(record: BridgeRecord) {
  if (snapshot.some((r) => r.burnTx.toLowerCase() === record.burnTx.toLowerCase())) return
  commit([record, ...snapshot])
}

export function updateBridgeRecord(burnTx: string, patch: Partial<BridgeRecord>) {
  commit(snapshot.map((r) => (r.burnTx.toLowerCase() === burnTx.toLowerCase() ? { ...r, ...patch } : r)))
}

export function removeBridgeRecord(burnTx: string) {
  commit(snapshot.filter((r) => r.burnTx.toLowerCase() !== burnTx.toLowerCase()))
}

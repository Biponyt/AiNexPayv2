import { publicClient } from './client'
import { getLocalTxs, updateLocalTx, type TxStatus } from './txStore'

const inflight = new Map<string, Promise<TxStatus>>()

/** A pending record that never reaches the chain is marked failed after this long. */
const DROPPED_AFTER_MS = 30 * 60 * 1000

async function resolve(hash: `0x${string}`): Promise<TxStatus> {
  for (;;) {
    try {
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        timeout: 120_000,
        pollingInterval: 1_000,
      })
      const status: TxStatus = receipt.status === 'success' ? 'confirmed' : 'failed'
      updateLocalTx(hash, {
        status,
        blockNumber: receipt.blockNumber.toString(),
        note: status === 'failed' ? 'Reverted onchain' : undefined,
      })
      return status
    } catch {
      // Timeout or RPC hiccup: check whether the network still knows this transaction.
      const record = getLocalTxs().find((t) => t.hash.toLowerCase() === hash.toLowerCase())
      if (!record) return 'pending'
      if (Date.now() - record.timestamp > DROPPED_AFTER_MS) {
        try {
          await publicClient.getTransaction({ hash })
        } catch (lookupError) {
          const name = (lookupError as { name?: string }).name
          if (name === 'TransactionNotFoundError') {
            updateLocalTx(hash, { status: 'failed', note: 'Dropped by the network' })
            return 'failed'
          }
        }
      }
      await new Promise((r) => setTimeout(r, 4_000))
    }
  }
}

/**
 * Watches a submitted transaction until the chain returns a receipt, then records the real
 * outcome. Safe to call repeatedly for the same hash.
 */
export function trackTx(hash: `0x${string}`): Promise<TxStatus> {
  const key = hash.toLowerCase()
  const existing = inflight.get(key)
  if (existing) return existing
  const promise = resolve(hash).finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}

/** Resumes tracking for transactions that were still pending when the page was last closed. */
export function resumePendingTracking() {
  for (const tx of getLocalTxs()) {
    if (tx.status === 'pending') void trackTx(tx.hash)
  }
}

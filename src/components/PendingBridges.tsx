import { useState } from 'react'
import { useAccount } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { chainByKey, completeNativeMint, fetchIrisStatus, txLink } from '@/lib/bridge'
import { removeBridgeRecord, updateBridgeRecord, useBridgeRecords, type BridgeRecord } from '@/lib/bridgeStore'
import { formatDateTime, isUserRejection, parseOnchainError } from '@/lib/format'
import { Button } from './ui'

function RecordRow({ record }: { record: BridgeRecord }) {
  const { connector, address } = useAccount()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const from = chainByKey(record.from)
  const to = chainByKey(record.to)
  const pending = record.status === 'pending'

  const onAction = async () => {
    if (busy || !address) return
    setBusy(true)
    try {
      if (record.mode === 'forwarder') {
        const status = await fetchIrisStatus(record)
        if (status.state === 'forwarded') {
          updateBridgeRecord(record.burnTx, { status: 'completed' })
          toast.success(`Delivered to ${to.name}`)
        } else {
          toast.info('Circle is still delivering this transfer. Check again shortly.')
        }
        return
      }
      if (!connector) throw new Error('Wallet not connected')
      const outcome = await completeNativeMint(record, address, await connector.getProvider())
      if (outcome.state === 'waiting') {
        toast.info('Circle has not attested this transfer yet. Try again in a moment.')
      } else if (outcome.state === 'already_minted') {
        updateBridgeRecord(record.burnTx, { status: 'completed', note: 'Already minted on the destination chain' })
        toast.success('This transfer was already completed.')
      } else {
        updateBridgeRecord(record.burnTx, { status: 'completed', mintTx: outcome.txHash })
        toast.success(`USDC minted on ${to.name}`)
        void queryClient.invalidateQueries({ queryKey: ['bridge-balance'] })
        void queryClient.invalidateQueries({ queryKey: ['readContract'] })
      }
    } catch (error) {
      if (!isUserRejection(error)) toast.error(parseOnchainError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold">
            <span className="tabular-nums">{record.amount} USDC</span>
            <span className="text-muted">·</span>
            <span>{from.name}</span>
            <ArrowRight className="size-3.5 text-muted" aria-hidden />
            <span>{to.name}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {formatDateTime(record.createdAt)} · {record.mode === 'native' ? 'Native CCTP' : 'Forwarding Service'}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${pending ? 'bg-warn/12 text-warn' : 'bg-success/12 text-success'}`}
        >
          {pending ? 'In progress' : 'Completed'}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold">
        <a href={txLink(from, record.burnTx)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-accent hover:underline">
          Burn tx <ExternalLink className="size-3" aria-hidden />
        </a>
        {record.mintTx && (
          <a href={txLink(to, record.mintTx)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-accent hover:underline">
            Mint tx <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
        {record.note && <span className="font-normal text-muted">{record.note}</span>}
      </div>

      {pending ? (
        <div className="mt-2 flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void onAction()} loading={busy}>
            {record.mode === 'native' ? `Complete on ${to.name}` : 'Check delivery'}
          </Button>
          {record.mode === 'forwarder' && (
            <button
              onClick={() => removeBridgeRecord(record.burnTx)}
              className="min-h-9 rounded-xl px-2.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Remove
            </button>
          )}
        </div>
      ) : (
        <button
          onClick={() => removeBridgeRecord(record.burnTx)}
          className="mt-1 min-h-9 rounded-xl text-xs font-semibold text-muted hover:text-ink"
        >
          Remove from list
        </button>
      )}
    </li>
  )
}

/** Transfers started in this browser: finish an interrupted native mint or track a completed one. */
export function PendingBridges({ address }: { address: `0x${string}` }) {
  const records = useBridgeRecords().filter((r) => r.account.toLowerCase() === address.toLowerCase())
  if (records.length === 0) return null
  const open = records.filter((r) => r.status === 'pending')
  const done = records.filter((r) => r.status === 'completed').slice(0, 5)

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-label="Bridge transfers">
      <h2 className="display text-lg font-bold">Your transfers</h2>
      {open.length > 0 && (
        <p className="mt-1 text-xs text-muted text-pretty">
          If a transfer was interrupted after the burn, complete it here. Your USDC is safe and can be minted on the destination chain.
        </p>
      )}
      <ul className="mt-3 space-y-2.5">
        {[...open, ...done].map((r) => (
          <RecordRow key={r.burnTx} record={r} />
        ))}
      </ul>
    </section>
  )
}

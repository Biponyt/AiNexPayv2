import { ArrowDownLeft, ArrowUpRight, Check, Copy, ExternalLink, Inbox, RefreshCw } from 'lucide-react'
import { clsx } from 'clsx'
import type { HistoryItem } from '@/hooks/useHistory'
import { useCopy } from '@/hooks/useCopy'
import { txUrl } from '@/lib/arc'
import { formatDateTime, formatUsdcDisplay, shortAddress, shortHash } from '@/lib/format'
import { Button, Skeleton, StatusBadge } from './ui'

function HashCopy({ hash }: { hash: string }) {
  const { copied, copy } = useCopy('Transaction hash copied')
  return (
    <button
      onClick={() => void copy(hash)}
      className="mono inline-flex min-h-8 items-center gap-1.5 rounded-lg text-[11px] text-muted transition-colors hover:text-ink"
      aria-label="Copy transaction hash"
    >
      {shortHash(hash)}
      {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
    </button>
  )
}

export function TxRow({ item, compact = false }: { item: HistoryItem; compact?: boolean }) {
  const sent = item.direction === 'sent'
  const counterparty = sent ? item.to : item.from
  const sign = sent ? '-' : '+'
  const failed = item.status === 'failed'

  return (
    <li className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
      <div className="flex items-center gap-3">
        <div
          className={clsx(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            sent ? 'bg-accent/12 text-accent' : 'bg-success/12 text-success',
          )}
        >
          {sent ? <ArrowUpRight className="size-5" aria-hidden /> : <ArrowDownLeft className="size-5" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">{sent ? 'Sent' : 'Received'}</span>
            <StatusBadge status={item.status} />
          </div>
          <p className="mono mt-0.5 truncate text-xs text-muted">
            {sent ? 'To' : 'From'} {shortAddress(counterparty)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className={clsx(
              'display text-[15px] font-semibold tabular-nums',
              failed ? 'text-muted line-through' : sent ? 'text-ink' : 'text-success',
            )}
          >
            {sign}
            {formatUsdcDisplay(item.amount)}
          </p>
          <p className="text-[11px] text-muted">USDC</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-2.5">
        <span className="text-[11px] text-muted">{formatDateTime(item.timestamp)}</span>
        <div className="flex items-center gap-3">
          {!compact && <HashCopy hash={item.hash} />}
          <a
            href={txUrl(item.hash)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
          >
            View on Explorer <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      </div>

      {!compact && (
        <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
          <dt className="text-muted">From</dt>
          <dd className="mono min-w-0 break-all text-ink-2">{item.from}</dd>
          <dt className="text-muted">To</dt>
          <dd className="mono min-w-0 break-all text-ink-2">{item.to}</dd>
        </dl>
      )}
      {item.note && <p className="mt-2 text-[11px] text-danger">{item.note}</p>}
    </li>
  )
}

export function TxListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="space-y-2.5" aria-busy aria-label="Loading transactions">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
            <Skeleton className="h-5 w-16" />
          </div>
          <Skeleton className="mt-4 h-3 w-full" />
        </li>
      ))}
    </ul>
  )
}

export function EmptyTransactions({ onSend }: { onSend?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-accent/10 text-accent">
        <Inbox className="size-6" aria-hidden />
      </div>
      <div>
        <p className="font-semibold">No transactions yet</p>
        <p className="mt-1 text-sm text-muted text-pretty">
          USDC you send or receive on Arc Testnet will appear here once it is confirmed onchain.
        </p>
      </div>
      {onSend && (
        <Button variant="secondary" size="sm" onClick={onSend}>
          Send USDC
        </Button>
      )}
    </div>
  )
}

export function ErrorState({ onRetry, retrying }: { onRetry: () => void; retrying?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-6 py-8 text-center">
      <p className="font-semibold">Could not load transactions</p>
      <p className="text-sm text-muted text-pretty">
        The explorer and the RPC node did not respond. Check your connection and try again.
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
        <RefreshCw className="size-3.5" aria-hidden /> Retry
      </Button>
    </div>
  )
}

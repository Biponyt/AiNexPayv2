import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { clsx } from 'clsx'
import { useWallet } from '@/hooks/useWallet'
import { useHistory } from '@/hooks/useHistory'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { EmptyTransactions, ErrorState, TxListSkeleton, TxRow } from '@/components/TxList'
import { Button, InlineNotice } from '@/components/ui'
import type { Tab } from '@/components/Nav'

type Filter = 'all' | 'sent' | 'received'

export function History({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { address, isConnected } = useWallet()
  const history = useHistory(address)
  const [filter, setFilter] = useState<Filter>('all')

  const visible = useMemo(
    () => (filter === 'all' ? history.items : history.items.filter((i) => i.direction === filter)),
    [history.items, filter],
  )

  if (!isConnected || !address) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <ConnectPrompt title="Connect to see your history" body="Connect your wallet to see the USDC you have sent and received." />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <section className="card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 className="display text-2xl font-bold">Transaction history</h1>
            <p className="mt-1 text-sm text-muted">USDC sent and received on Arc Testnet.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void history.refresh()} disabled={history.isRefetching} aria-label="Refresh history">
            <RefreshCw className={clsx('size-3.5', history.isRefetching && 'animate-spin')} aria-hidden />
            Refresh
          </Button>
        </div>

        <div className="mb-4 flex gap-2" role="tablist" aria-label="Filter transactions">
          {(['all', 'sent', 'received'] as Filter[]).map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={clsx(
                'min-h-9 rounded-full px-4 text-xs font-semibold capitalize transition-colors',
                filter === f ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-muted hover:text-ink',
              )}
            >
              {f}
            </button>
          ))}
        </div>

        {history.source === 'rpc' && (
          <div className="mb-4">
            <InlineNotice tone="warn">
              The explorer index is unreachable, so only recent activity (about the last hour) is shown, read directly from the
              RPC node.
            </InlineNotice>
          </div>
        )}

        {history.isLoading && history.items.length === 0 ? (
          <TxListSkeleton rows={4} />
        ) : history.isError ? (
          <ErrorState onRetry={() => void history.refresh()} retrying={history.isRefetching} />
        ) : visible.length === 0 ? (
          filter === 'all' ? (
            <EmptyTransactions onSend={() => onNavigate('send')} />
          ) : (
            <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
              No {filter} transactions found.
            </p>
          )
        ) : (
          <ul className="space-y-2.5">
            {visible.map((item) => (
              <TxRow key={item.id} item={item} />
            ))}
          </ul>
        )}

        {history.hasMore && (
          <Button variant="secondary" className="mt-4 w-full" onClick={history.loadMore} loading={history.isFetchingMore}>
            Load more
          </Button>
        )}
      </section>
    </div>
  )
}

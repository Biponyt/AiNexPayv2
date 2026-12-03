import { ArrowDownLeft, ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useWallet, useUsdcBalance } from '@/hooks/useWallet'
import { useHistory } from '@/hooks/useHistory'
import { useCopy } from '@/hooks/useCopy'
import { ARC_FACTS } from '@/lib/arc'
import { formatUsdcDisplay, shortAddress } from '@/lib/format'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { EmptyTransactions, ErrorState, TxListSkeleton, TxRow } from '@/components/TxList'
import { Button, Skeleton } from '@/components/ui'
import type { Tab } from '@/components/Nav'

export function Dashboard({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { address, isConnected, wrongNetwork } = useWallet()
  const { balance, isLoading, isError, isFetching, refetch } = useUsdcBalance(address)
  const history = useHistory(address)
  const { copied, copy } = useCopy('Address copied')

  if (!isConnected || !address) {
    return <ConnectPrompt title="Your USDC, on Arc Testnet" />
  }

  const [whole, fraction] = (balance !== undefined ? formatUsdcDisplay(balance) : '').split('.')

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section aria-label="Balance" className="card relative overflow-hidden rounded-3xl p-5 sm:p-6 lg:self-start">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-accent/15 blur-3xl"
        />
        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              <TokenUSDC variant="branded" size={18} /> Total USDC balance
            </span>
            <button
              onClick={() => void refetch()}
              aria-label="Refresh balance"
              className="flex size-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-4 min-h-[56px]">
            {isLoading ? (
              <Skeleton className="h-12 w-52" />
            ) : isError || balance === undefined ? (
              <div>
                <p className="display text-4xl font-bold text-muted">Unavailable</p>
                <button onClick={() => void refetch()} className="mt-1 text-sm font-semibold text-accent hover:underline">
                  Retry
                </button>
              </div>
            ) : (
              <p className="display flex items-baseline gap-1.5 break-all tabular-nums">
                <span className="text-5xl font-bold sm:text-[56px]">{whole}</span>
                {fraction && <span className="text-2xl font-semibold text-muted">.{fraction}</span>}
                <span className="ml-1 text-lg font-medium text-muted">USDC</span>
              </p>
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted">Read live from the USDC contract on {ARC_FACTS.name}</p>

          <button
            onClick={() => void copy(address)}
            className="mt-5 flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-3.5 text-left transition-colors hover:bg-accent/10"
            aria-label="Copy wallet address"
          >
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Wallet</span>
              <span className="mono block truncate text-[13px]">{shortAddress(address, 10, 8)}</span>
            </span>
            {copied ? <Check className="size-4 shrink-0 text-success" /> : <Copy className="size-4 shrink-0 text-muted" />}
          </button>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button size="lg" onClick={() => onNavigate('send')}>
              <ArrowUpRight className="size-[18px]" aria-hidden /> Send USDC
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onNavigate('receive')}>
              <ArrowDownLeft className="size-[18px]" aria-hidden /> Receive USDC
            </Button>
          </div>

          {wrongNetwork && (
            <p className="mt-3 text-xs text-warn">
              Your wallet is on another network. Balance shown is your {ARC_FACTS.name} balance.
            </p>
          )}
        </div>
      </section>

      <section aria-label="Recent transactions" className="card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="display text-lg font-bold">Recent transactions</h2>
          <button onClick={() => onNavigate('history')} className="text-sm font-semibold text-accent hover:underline">
            View all
          </button>
        </div>
        {history.isLoading && history.items.length === 0 ? (
          <TxListSkeleton />
        ) : history.isError ? (
          <ErrorState onRetry={() => void history.refresh()} retrying={history.isRefetching} />
        ) : history.items.length === 0 ? (
          <EmptyTransactions onSend={() => onNavigate('send')} />
        ) : (
          <ul className="space-y-2.5">
            {history.items.slice(0, 5).map((item) => (
              <TxRow key={item.id} item={item} compact />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

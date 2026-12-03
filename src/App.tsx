import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/Header'
import { Nav, TABS, type Tab } from '@/components/Nav'
import { NetworkBanner } from '@/components/NetworkBanner'
import { useWallet } from '@/hooks/useWallet'
import { useHistory } from '@/hooks/useHistory'
import { useSendUsdc } from '@/hooks/useSendUsdc'
import { ARC_FACTS } from '@/lib/arc'
import { formatUsdcDisplay, shortAddress } from '@/lib/format'
import { resumePendingTracking } from '@/lib/txTracker'
import { Dashboard } from '@/views/Dashboard'
import { Send } from '@/views/Send'
import { Receive } from '@/views/Receive'
import { Swap } from '@/views/Swap'
import { Bridge } from '@/views/Bridge'
import { History } from '@/views/History'

function readTab(): Tab {
  const value = new URLSearchParams(window.location.search).get('tab')
  return TABS.some((t) => t.id === value) ? (value as Tab) : 'dashboard'
}

/** Announces incoming USDC once it shows up in the indexed history. */
function useIncomingNotifier(address: `0x${string}` | undefined) {
  const { items, chainLoaded } = useHistory(address)
  const seen = useRef<{ owner?: string; ids: Set<string> }>({ ids: new Set() })

  useEffect(() => {
    if (!address || !chainLoaded) return
    const owner = address.toLowerCase()
    const state = seen.current
    if (state.owner !== owner) {
      state.owner = owner
      state.ids = new Set(items.map((i) => i.id))
      return
    }
    for (const item of items) {
      if (state.ids.has(item.id)) continue
      state.ids.add(item.id)
      if (item.origin === 'chain' && item.direction === 'received' && Date.now() - item.timestamp < 10 * 60 * 1000) {
        toast.success(`Received ${formatUsdcDisplay(item.amount)} USDC from ${shortAddress(item.from)}`)
      }
    }
  }, [address, chainLoaded, items])
}

export default function App() {
  const [tab, setTab] = useState<Tab>(readTab)
  const { address } = useWallet()
  const sender = useSendUsdc()

  useIncomingNotifier(address)

  useEffect(() => {
    resumePendingTracking()
  }, [])

  const navigate = useCallback((next: Tab) => {
    setTab(next)
    const url = new URL(window.location.href)
    if (next === 'dashboard') url.searchParams.delete('tab')
    else url.searchParams.set('tab', next)
    window.history.replaceState(null, '', url)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return (
    <div className="app-bg min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto max-w-6xl space-y-3 px-4 py-3">
          <Header />
          <Nav tab={tab} onChange={navigate} variant="bar" />
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-10 pt-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:pt-8">
        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-4">
            <Nav tab={tab} onChange={navigate} variant="side" />
            <div className="card rounded-2xl p-4 text-xs text-muted">
              <p className="font-semibold text-ink-2">{ARC_FACTS.name}</p>
              <p className="mt-1 tabular-nums">Chain ID {ARC_FACTS.chainId}</p>
              <p className="mt-1">Gas is paid in USDC.</p>
              <a
                href={ARC_FACTS.explorerBase}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                Explorer <ExternalLink className="size-3" aria-hidden />
              </a>
            </div>
          </div>
        </aside>

        <main className="min-w-0 space-y-4">
          {tab !== 'bridge' && <NetworkBanner />}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {tab === 'dashboard' && <Dashboard onNavigate={navigate} />}
              {tab === 'send' && <Send sender={sender} />}
              {tab === 'receive' && <Receive />}
              {tab === 'swap' && <Swap />}
              {tab === 'bridge' && <Bridge />}
              {tab === 'history' && <History onNavigate={navigate} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

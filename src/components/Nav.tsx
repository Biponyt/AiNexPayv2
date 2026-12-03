import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, History, Waypoints, LayoutDashboard, type LucideIcon } from 'lucide-react'
import { clsx } from 'clsx'

export type Tab = 'dashboard' | 'send' | 'receive' | 'swap' | 'bridge' | 'history'

export const TABS: { id: Tab; label: string; short: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { id: 'send', label: 'Send', short: 'Send', icon: ArrowUpRight },
  { id: 'receive', label: 'Receive', short: 'Receive', icon: ArrowDownLeft },
  { id: 'swap', label: 'Swap', short: 'Swap', icon: ArrowLeftRight },
  { id: 'bridge', label: 'Bridge', short: 'Bridge', icon: Waypoints },
  { id: 'history', label: 'History', short: 'History', icon: History },
]

interface NavProps {
  tab: Tab
  onChange: (tab: Tab) => void
  variant: 'bar' | 'side'
}

export function Nav({ tab, onChange, variant }: NavProps) {
  return (
    <nav
      aria-label="Main"
      className={clsx(
        variant === 'bar'
          ? 'grid grid-cols-6 gap-1 rounded-2xl border border-line bg-surface p-1 lg:hidden'
          : 'hidden flex-col gap-1 lg:flex',
      )}
    >
      {TABS.map(({ id, label, short, icon: Icon }) => {
        const active = tab === id
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={active ? 'page' : undefined}
            className={clsx(
              'flex items-center justify-center gap-2 rounded-xl text-[13px] font-semibold transition-colors',
              variant === 'bar' ? 'min-h-11 flex-col py-1.5 text-[11px] sm:flex-row sm:text-[13px]' : 'min-h-12 justify-start px-4 text-sm',
              active ? 'bg-primary text-primary-ink' : 'text-muted hover:bg-ink/5 hover:text-ink',
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
            {variant === 'bar' ? short : label}
          </button>
        )
      })}
    </nav>
  )
}

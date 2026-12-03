import { ArrowDownLeft, ArrowUpRight, History, LayoutDashboard, type LucideIcon } from 'lucide-react'
import { clsx } from 'clsx'

export type Tab = 'dashboard' | 'send' | 'receive' | 'history'

export const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'send', label: 'Send', icon: ArrowUpRight },
  { id: 'receive', label: 'Receive', icon: ArrowDownLeft },
  { id: 'history', label: 'History', icon: History },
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
          ? 'grid grid-cols-4 gap-1 rounded-2xl border border-line bg-surface p-1 lg:hidden'
          : 'hidden flex-col gap-1 lg:flex',
      )}
    >
      {TABS.map(({ id, label, icon: Icon }) => {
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
            {label}
          </button>
        )
      })}
    </nav>
  )
}

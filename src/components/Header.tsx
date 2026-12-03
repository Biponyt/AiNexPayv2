import { useEffect, useRef, useState } from 'react'
import { ConnectKitButton } from 'connectkit'
import { Check, Copy, ExternalLink, LogOut, Moon, Sun, Wallet } from 'lucide-react'
import { clsx } from 'clsx'
import { useWallet } from '@/hooks/useWallet'
import { useCopy } from '@/hooks/useCopy'
import { useTheme } from '@/theme'
import { addressUrl, ARC_FACTS } from '@/lib/arc'
import { shortAddress } from '@/lib/format'
import { Brand } from './Logo'

export function ConnectButton({ className, label = 'Connect wallet' }: { className?: string; label?: string }) {
  return (
    <ConnectKitButton.Custom>
      {({ show, isConnecting }) => (
        <button
          onClick={show}
          disabled={isConnecting}
          className={clsx(
            'inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-ink',
            'transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60',
            className,
          )}
        >
          <Wallet className="size-4" aria-hidden />
          {isConnecting ? 'Connecting…' : label}
        </button>
      )}
    </ConnectKitButton.Custom>
  )
}

export function NetworkPill() {
  const { isConnected, wrongNetwork, isConnecting } = useWallet()
  let dot = 'bg-muted'
  let text = 'Not connected'
  if (isConnecting) {
    dot = 'bg-warn animate-pulse'
    text = 'Connecting'
  } else if (isConnected && wrongNetwork) {
    dot = 'bg-danger'
    text = 'Wrong network'
  } else if (isConnected) {
    dot = 'bg-success'
    text = ARC_FACTS.name
  }
  return (
    <div
      className="hidden items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-2 sm:flex"
      aria-live="polite"
    >
      <span className={clsx('size-2 rounded-full', dot)} aria-hidden />
      {text}
    </div>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  return (
    <button
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className="flex size-11 items-center justify-center rounded-2xl border border-line bg-surface-2 text-ink-2 transition-colors hover:text-ink"
    >
      {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  )
}

function AccountMenu({ address }: { address: `0x${string}` }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { disconnect, connectorName } = useWallet()
  const { copied, copy } = useCopy('Address copied')

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-surface-2 px-3 text-sm font-semibold transition-colors hover:bg-accent/10"
      >
        <span className="size-2 rounded-full bg-success" aria-hidden />
        <span className="mono text-[13px]">{shortAddress(address, 6, 4)}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="card absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl p-1.5"
        >
          <div className="px-3 pb-2 pt-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              {connectorName ?? 'Wallet'}
            </p>
            <p className="mono mt-1 break-all text-xs text-ink-2">{address}</p>
          </div>
          <button
            role="menuitem"
            onClick={() => void copy(address)}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-ink/5"
          >
            {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
            Copy address
          </button>
          <a
            role="menuitem"
            href={addressUrl(address)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-ink/5"
          >
            <ExternalLink className="size-4" />
            View on explorer
          </a>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              disconnect()
            }}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm text-danger hover:bg-danger/10"
          >
            <LogOut className="size-4" />
            Disconnect
          </button>
        </div>
      )}
    </div>
  )
}

export function Header() {
  const { address, isConnected } = useWallet()
  return (
    <div className="flex items-center justify-between gap-3">
      <Brand />
      <div className="flex items-center gap-2">
        <NetworkPill />
        <ThemeToggle />
        {isConnected && address ? <AccountMenu address={address} /> : <ConnectButton label="Connect" />}
      </div>
    </div>
  )
}

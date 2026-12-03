import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { clsx } from 'clsx'
import type { TxStatus } from '@/lib/txStore'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx('skeleton rounded-lg', className)} />
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  size?: 'md' | 'lg' | 'sm'
}

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-primary-ink hover:brightness-110 shadow-[0_8px_24px_-12px_rgb(var(--accent)/0.7)]',
  secondary: 'bg-surface-2 text-ink border border-line hover:bg-accent/10',
  ghost: 'bg-transparent text-ink-2 hover:bg-ink/5',
  danger: 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/15',
}

const sizes = {
  sm: 'min-h-9 px-3 text-xs rounded-xl gap-1.5',
  md: 'min-h-11 px-4 text-sm rounded-2xl gap-2',
  lg: 'min-h-[52px] px-5 text-[15px] rounded-2xl gap-2',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center font-semibold transition-all duration-150 active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
})

const statusStyles: Record<TxStatus, { label: string; cls: string; icon: ReactNode }> = {
  pending: {
    label: 'Pending',
    cls: 'bg-warn/12 text-warn',
    icon: <Loader2 className="size-3 animate-spin" aria-hidden />,
  },
  confirmed: {
    label: 'Confirmed',
    cls: 'bg-success/12 text-success',
    icon: <CheckCircle2 className="size-3" aria-hidden />,
  },
  failed: {
    label: 'Failed',
    cls: 'bg-danger/12 text-danger',
    icon: <XCircle className="size-3" aria-hidden />,
  },
}

export function StatusBadge({ status }: { status: TxStatus }) {
  const s = statusStyles[status]
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide',
        s.cls,
      )}
    >
      {s.icon}
      {s.label}
    </span>
  )
}

export function InlineNotice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'danger'
  children: ReactNode
}) {
  const tones = {
    info: 'bg-accent/10 text-ink-2 border-accent/25',
    warn: 'bg-warn/10 text-ink-2 border-warn/30',
    danger: 'bg-danger/10 text-ink-2 border-danger/30',
  }
  return (
    <div className={clsx('flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-sm', tones[tone])} role="status">
      <AlertCircle
        className={clsx('mt-0.5 size-4 shrink-0', tone === 'danger' ? 'text-danger' : tone === 'warn' ? 'text-warn' : 'text-accent')}
        aria-hidden
      />
      <div className="min-w-0 text-pretty">{children}</div>
    </div>
  )
}

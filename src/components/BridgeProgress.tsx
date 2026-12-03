import { Check, ExternalLink, Loader2, X } from 'lucide-react'
import { clsx } from 'clsx'

export interface StepView {
  id: string
  label: string
  detail?: string
  state: 'todo' | 'active' | 'done' | 'error'
  href?: string
}

/** Real step progress for a CCTP transfer. Each step turns done only when the SDK reports it. */
export function BridgeProgress({ steps }: { steps: StepView[] }) {
  return (
    <ol className="space-y-0" aria-label="Bridge progress">
      {steps.map((step, i) => (
        <li key={step.id} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className={clsx('absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-px', step.state === 'done' ? 'bg-success/50' : 'bg-line')}
            />
          )}
          <span
            className={clsx(
              'z-10 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
              step.state === 'done' && 'border-success/40 bg-success/15 text-success',
              step.state === 'active' && 'border-accent/50 bg-accent/15 text-accent',
              step.state === 'error' && 'border-danger/40 bg-danger/15 text-danger',
              step.state === 'todo' && 'border-line bg-surface-2 text-muted',
            )}
          >
            {step.state === 'done' ? (
              <Check className="size-3.5" aria-hidden />
            ) : step.state === 'active' ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : step.state === 'error' ? (
              <X className="size-3.5" aria-hidden />
            ) : (
              i + 1
            )}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className={clsx('text-sm font-semibold', step.state === 'todo' && 'text-muted')}>{step.label}</p>
            {step.detail && <p className="mt-0.5 text-xs text-muted text-pretty">{step.detail}</p>}
            {step.href && (
              <a
                href={step.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                View on Explorer <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}

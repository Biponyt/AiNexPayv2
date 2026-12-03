import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, ExternalLink, Loader2, ShieldCheck, X, XCircle } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import type { SendState } from '@/hooks/useSendUsdc'
import { ARC_FACTS, txUrl } from '@/lib/arc'
import { formatUsdcDisplay, shortAddress } from '@/lib/format'
import { Button } from './ui'

interface ConfirmSheetProps {
  open: boolean
  state: SendState
  to: `0x${string}`
  amount: bigint
  feeText: string
  onConfirm: () => void
  onClose: () => void
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  )
}

export function ConfirmSheet({ open, state, to, amount, feeText, onConfirm, onClose }: ConfirmSheetProps) {
  const phase = state.phase
  const locked = phase === 'wallet'

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [open, locked, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !locked && onClose()}
        >
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Confirm payment"
            className="card relative w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-3 sm:hidden">
              <div className="h-1 w-10 rounded-full bg-ink/15" />
            </div>
            <div className="max-h-[85dvh] overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:pt-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="display text-lg font-bold">
                  {phase === 'idle' && 'Review payment'}
                  {phase === 'wallet' && 'Confirm in your wallet'}
                  {phase === 'pending' && 'Payment pending'}
                  {phase === 'confirmed' && 'Payment confirmed'}
                  {phase === 'failed' && 'Payment failed'}
                </h2>
                <button
                  onClick={onClose}
                  disabled={locked}
                  aria-label="Close"
                  className="flex size-9 items-center justify-center rounded-xl text-muted hover:bg-ink/5 hover:text-ink disabled:opacity-30"
                >
                  <X className="size-5" />
                </button>
              </div>

              <div className="flex flex-col items-center py-4">
                {phase === 'confirmed' ? (
                  <CheckCircle2 className="mb-2 size-12 text-success" aria-hidden />
                ) : phase === 'failed' ? (
                  <XCircle className="mb-2 size-12 text-danger" aria-hidden />
                ) : phase === 'wallet' || phase === 'pending' ? (
                  <Loader2 className="mb-2 size-12 animate-spin text-accent" aria-hidden />
                ) : (
                  <TokenUSDC variant="branded" size={44} className="mb-2" />
                )}
                <p className="display flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-4xl font-bold">{formatUsdcDisplay(amount)}</span>
                  <span className="text-lg text-muted">USDC</span>
                </p>
              </div>

              <dl className="divide-y divide-line rounded-2xl border border-line bg-surface-2/60 px-4">
                <Row label="To">
                  <span className="mono break-all text-[12px]">{to}</span>
                </Row>
                <Row label="Network">{ARC_FACTS.name}</Row>
                <Row label="Network fee">{feeText}</Row>
                {state.hash && (
                  <Row label="Transaction">
                    <span className="mono text-[12px]">{shortAddress(state.hash, 10, 8)}</span>
                  </Row>
                )}
              </dl>

              {phase === 'wallet' && (
                <p className="mt-4 text-center text-sm text-muted text-pretty">
                  Approve the transfer in your wallet. Nothing is sent until you confirm there.
                </p>
              )}
              {phase === 'pending' && (
                <p className="mt-4 text-center text-sm text-muted text-pretty">
                  Submitted. Waiting for the network to confirm. You can close this and track it in History.
                </p>
              )}
              {phase === 'confirmed' && (
                <p className="mt-4 text-center text-sm text-success">Confirmed onchain.</p>
              )}
              {phase === 'failed' && state.error && (
                <p className="mt-4 text-center text-sm text-danger text-pretty">{state.error}</p>
              )}

              {state.hash && (
                <a
                  href={txUrl(state.hash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-accent hover:underline"
                >
                  View on Explorer <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}

              <div className="mt-4 space-y-2">
                {phase === 'idle' && (
                  <>
                    <Button size="lg" className="w-full" onClick={onConfirm}>
                      Confirm and send
                    </Button>
                    <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
                      <ShieldCheck className="size-3.5" aria-hidden />
                      Blockchain transfers cannot be reversed.
                    </p>
                  </>
                )}
                {phase === 'wallet' && (
                  <Button size="lg" className="w-full" loading disabled>
                    Waiting for wallet
                  </Button>
                )}
                {phase === 'pending' && (
                  <Button size="lg" variant="secondary" className="w-full" onClick={onClose}>
                    Close
                  </Button>
                )}
                {phase === 'confirmed' && (
                  <Button size="lg" className="w-full" onClick={onClose}>
                    Done
                  </Button>
                )}
                {phase === 'failed' && (
                  <Button size="lg" variant="secondary" className="w-full" onClick={onClose}>
                    Back to form
                  </Button>
                )}
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

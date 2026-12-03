import { useCallback, useMemo, useState } from 'react'
import { isAddress, zeroAddress } from 'viem'
import { ClipboardPaste, Loader2 } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { toast } from 'sonner'
import { useUsdcBalance, useWallet } from '@/hooks/useWallet'
import { useFeeEstimate } from '@/hooks/useFeeEstimate'
import type { useSendUsdc } from '@/hooks/useSendUsdc'
import { ARC_FACTS, USDC_ADDRESS } from '@/lib/arc'
import { formatUsdcDisplay, isUserRejection } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { ConfirmSheet } from '@/components/ConfirmSheet'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { Button, InlineNotice, Skeleton } from '@/components/ui'

type Sender = ReturnType<typeof useSendUsdc>

const AMOUNT_PATTERN = /^\d*\.?\d{0,6}$/

export function Send({ sender }: { sender: Sender }) {
  const { address, isConnected, wrongNetwork, switchToArc, isSwitching } = useWallet()
  const { balance, isLoading: balanceLoading, isError: balanceError } = useUsdcBalance(address)
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [touched, setTouched] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)

  const recipient = to.trim()
  const strictValid = isAddress(recipient)
  const looseValid = isAddress(recipient, { strict: false })

  const recipientError = useMemo(() => {
    if (!recipient) return null
    if (!touched && recipient.length < 42) return null
    if (!looseValid) return 'Enter a valid wallet address (0x followed by 40 characters).'
    if (!strictValid) return 'Address checksum does not match. Check the address for typos.'
    if (recipient.toLowerCase() === zeroAddress) return 'You cannot send to the zero address.'
    if (recipient.toLowerCase() === USDC_ADDRESS.toLowerCase()) return 'That is the USDC token contract, not a wallet.'
    if (address && recipient.toLowerCase() === address.toLowerCase()) return 'You cannot send USDC to your own address.'
    return null
  }, [recipient, touched, looseValid, strictValid, address])

  const recipientOk = Boolean(recipient) && !recipientError && strictValid
  const feeQuery = useFeeEstimate(address, recipientOk ? (recipient) : undefined)
  const reserve = feeQuery.data?.reserveUsdc

  const parsed = useMemo(() => {
    if (!amount || amount === '.') return null
    try {
      return parseUsdc(amount)
    } catch {
      return null
    }
  }, [amount])

  const amountError = useMemo(() => {
    if (!amount) return null
    if (parsed === null) return 'Enter a valid amount.'
    if (parsed <= 0n) return 'Amount must be greater than 0.'
    if (balance === undefined) return null
    if (parsed > balance) return `Insufficient balance. You have ${formatUsdcDisplay(balance)} USDC.`
    if (reserve !== undefined && parsed + reserve > balance) {
      return `Leave room for the network fee (about ${formatUsdcDisplay(reserve, 2, 6)} USDC). Gas is paid in USDC on Arc.`
    }
    return null
  }, [amount, parsed, balance, reserve])

  const maxRaw = balance !== undefined && reserve !== undefined && balance > reserve ? balance - reserve : 0n
  const canMax = maxRaw > 0n

  const ready = recipientOk && parsed !== null && parsed > 0n && !amountError && balance !== undefined
  const feeText = feeQuery.isLoading
    ? 'Estimating…'
    : feeQuery.data?.estimatedUsdcFixed
      ? `≈ ${feeQuery.data.estimatedUsdcFixed} USDC`
      : 'Estimate unavailable'

  const onAmountChange = (value: string) => {
    const v = value.replace(',', '.').replace(/\s/g, '')
    if (AMOUNT_PATTERN.test(v)) setAmount(v)
  }

  const onPaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      setTo(text.trim())
      setTouched(true)
    } catch {
      toast.error('Paste is blocked by your browser. Long-press the field to paste.')
    }
  }

  const closeSheet = useCallback(() => {
    if (sender.state.phase === 'confirmed') {
      setTo('')
      setAmount('')
      setTouched(false)
      sender.reset()
    } else if (sender.state.phase === 'failed' || sender.state.phase === 'idle') {
      sender.reset()
    }
    setSheetOpen(false)
  }, [sender])

  const onReview = async () => {
    if (wrongNetwork) {
      try {
        await switchToArc()
      } catch (error) {
        if (!isUserRejection(error)) toast.error('Could not switch network. Add Arc Testnet in your wallet and retry.')
      }
      return
    }
    setTouched(true)
    if (ready) setSheetOpen(true)
  }

  const onConfirm = () => {
    if (ready && parsed !== null) void sender.send(recipient, parsed)
  }

  if (!isConnected || !address) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <ConnectPrompt title="Connect to send USDC" />
      </div>
    )
  }

  const busy = sender.busy
  const sheetTo = (sender.state.to ?? recipient) as `0x${string}`
  const sheetAmount = sender.state.amount ?? parsed ?? 0n

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <section className="card rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="display text-2xl font-bold">Send USDC</h1>
            <p className="mt-1 text-sm text-muted">Transfer USDC on {ARC_FACTS.name}.</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Available</p>
            {balanceLoading ? (
              <Skeleton className="ml-auto mt-1 h-5 w-20" />
            ) : (
              <p className="display text-base font-semibold tabular-nums">
                {balance !== undefined ? formatUsdcDisplay(balance) : '—'} <span className="text-muted">USDC</span>
              </p>
            )}
          </div>
        </div>

        {balance === 0n && (
          <div className="mb-4">
            <InlineNotice tone="warn">
              Your balance is 0 USDC. Get test USDC from the{' '}
              <a
                href="https://faucet.circle.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent underline"
              >
                Circle faucet
              </a>{' '}
              to send a payment. Gas fees are paid in USDC too.
            </InlineNotice>
          </div>
        )}
        {balanceError && (
          <div className="mb-4">
            <InlineNotice tone="danger">Could not read your balance from the network. Retrying automatically.</InlineNotice>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="recipient" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Recipient address
            </label>
            <div className="field flex items-center gap-2 rounded-2xl px-3.5">
              <input
                id="recipient"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                onBlur={() => setTouched(true)}
                disabled={busy}
                placeholder="0x…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-invalid={Boolean(recipientError)}
                aria-describedby={recipientError ? 'recipient-error' : undefined}
                className="mono min-h-[52px] w-full min-w-0 bg-transparent text-[13px] outline-none"
              />
              <button
                onClick={() => void onPaste()}
                disabled={busy}
                className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-accent hover:bg-accent/10 disabled:opacity-40"
              >
                <ClipboardPaste className="size-3.5" aria-hidden /> Paste
              </button>
            </div>
            {recipientError && (
              <p id="recipient-error" className="mt-1.5 text-xs text-danger">
                {recipientError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="amount" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Amount
            </label>
            <div className="field rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3">
                <input
                  id="amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => onAmountChange(e.target.value)}
                  disabled={busy}
                  placeholder="0.00"
                  autoComplete="off"
                  aria-invalid={Boolean(amountError)}
                  aria-describedby={amountError ? 'amount-error' : undefined}
                  className="display w-full min-w-0 bg-transparent text-4xl font-bold tabular-nums outline-none"
                />
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-sm font-semibold">
                  <TokenUSDC variant="branded" size={18} /> USDC
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-muted">
                  {reserve !== undefined && balance !== undefined && !canMax && balance > 0n
                    ? 'Balance too low to cover fees'
                    : 'Max leaves room for the network fee'}
                </span>
                <button
                  onClick={() => canMax && setAmount(formatUsdc(maxRaw))}
                  disabled={busy || !canMax}
                  className="min-h-8 rounded-lg px-2.5 text-xs font-bold text-accent hover:bg-accent/10 disabled:opacity-40"
                >
                  MAX
                </button>
              </div>
            </div>
            {amountError && (
              <p id="amount-error" className="mt-1.5 text-xs text-danger">
                {amountError}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 px-4 py-1">
            <div className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-muted">Network fee</span>
              <span className="flex items-center gap-1.5 font-medium tabular-nums">
                {feeQuery.isLoading && recipientOk && <Loader2 className="size-3.5 animate-spin text-muted" aria-hidden />}
                {recipientOk ? feeText : 'Enter a recipient'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-line py-2.5 text-sm">
              <span className="text-muted">Recipient receives</span>
              <span className="font-medium tabular-nums">
                {parsed !== null && parsed > 0n ? `${formatUsdcDisplay(parsed)} USDC` : '—'}
              </span>
            </div>
          </div>

          {busy && !sheetOpen && (
            <InlineNotice>
              A payment is in progress.{' '}
              <button onClick={() => setSheetOpen(true)} className="font-semibold text-accent underline">
                View status
              </button>
            </InlineNotice>
          )}

          <Button
            size="lg"
            className="w-full"
            onClick={() => void onReview()}
            loading={isSwitching}
            disabled={busy || (!wrongNetwork && !ready)}
          >
            {wrongNetwork ? `Switch to ${ARC_FACTS.name}` : 'Review payment'}
          </Button>
        </div>
      </section>

      <ConfirmSheet
        open={sheetOpen}
        state={sender.state}
        to={sheetTo}
        amount={sheetAmount}
        feeText={feeText}
        onConfirm={onConfirm}
        onClose={closeSheet}
      />
    </div>
  )
}

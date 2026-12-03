import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAccount, useReadContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { ArrowDownUp, CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { TokenEURC, TokenUSDC } from '@web3icons/react'
import { clsx } from 'clsx'
import type { SwapEstimate } from '@circle-fin/app-kit'
import { useWallet } from '@/hooks/useWallet'
import { ARC_CHAIN_ID, ARC_FACTS, txUrl } from '@/lib/arc'
import { publicClient } from '@/lib/client'
import { formatUsdcDisplay, isUserRejection, shortAddress } from '@/lib/format'
import {
  SWAP_CHAIN,
  SWAP_TOKENS,
  USDC_GAS_BUFFER_RAW,
  buildAdapter,
  getKit,
  otherToken,
  rateString,
  toRaw6,
  type SwapToken,
} from '@/lib/swap'
import { formatUsdc, parseUnitsExact } from '@/onchain-money'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { Button, InlineNotice, Skeleton } from '@/components/ui'

const SLIPPAGE_OPTIONS = [
  { bps: 50, label: '0.5%' },
  { bps: 100, label: '1%' },
  { bps: 300, label: '3%' },
]

const AMOUNT_PATTERN = /^\d*\.?\d{0,6}$/

function TokenIcon({ token, size = 28 }: { token: SwapToken; size?: number }) {
  return token === 'USDC' ? (
    <TokenUSDC variant="branded" size={size} />
  ) : (
    <TokenEURC variant="branded" size={size} />
  )
}

type Quote =
  | { key: string; estimate: SwapEstimate; account: string }
  | { key: string; message: string }

type Outcome =
  | { phase: 'idle' }
  | { phase: 'wallet' }
  | { phase: 'confirming'; hash?: `0x${string}` }
  | { phase: 'confirmed'; hash: `0x${string}`; amountOut?: string; tokenOut: SwapToken }
  | { phase: 'failed'; message: string; hash?: `0x${string}` }

function useTokenBalance(token: SwapToken, owner: `0x${string}` | undefined) {
  const address = SWAP_TOKENS[token].address
  const q = useReadContract({
    address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: owner ? [owner] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: Boolean(owner && address), refetchInterval: 10_000 },
  })
  return { balance: q.data, isLoading: q.isLoading }
}

export function Swap() {
  const { address, isConnected, wrongNetwork, switchToArc, isSwitching } = useWallet()
  const { connector } = useAccount()
  const queryClient = useQueryClient()

  const [from, setFrom] = useState<SwapToken>('USDC')
  const [amount, setAmount] = useState('')
  const [slippageBps, setSlippageBps] = useState(100)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [outcome, setOutcome] = useState<Outcome>({ phase: 'idle' })
  const [retryTick, setRetryTick] = useState(0)
  const requestId = useRef(0)
  const locked = useRef(false)

  const to = otherToken(from)
  const fromBal = useTokenBalance(from, address)
  const toBal = useTokenBalance(to, address)
  const tokensConfigured = Boolean(SWAP_TOKENS.EURC.address)

  const parsed = useMemo(() => {
    if (!amount || amount === '.') return null
    try {
      return parseUnitsExact(amount, 6)
    } catch {
      return null
    }
  }, [amount])

  const amountError = useMemo(() => {
    if (!amount) return null
    if (parsed === null) return 'Enter a valid amount.'
    if (parsed <= 0n) return 'Amount must be greater than 0.'
    if (fromBal.balance === undefined) return null
    if (parsed > fromBal.balance) return `Insufficient ${from}. You have ${formatUsdcDisplay(fromBal.balance)} ${from}.`
    if (from === 'USDC' && parsed + USDC_GAS_BUFFER_RAW > fromBal.balance) {
      return 'Keep a little USDC for gas fees (about 0.05 USDC). Gas is paid in USDC on Arc.'
    }
    return null
  }, [amount, parsed, fromBal.balance, from])

  const valid = parsed !== null && parsed > 0n && !amountError && fromBal.balance !== undefined
  const quoteKey = `${address}:${from}:${amount}:${slippageBps}`
  const busy = outcome.phase === 'wallet' || outcome.phase === 'confirming'

  const eligible = valid && Boolean(address) && Boolean(connector) && !wrongNetwork && tokensConfigured

  // Fetch a read-only estimate when the inputs settle. Nothing is sent from here.
  useEffect(() => {
    if (!eligible || !address || !connector) return
    const id = ++requestId.current
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [kit, provider] = await Promise.all([getKit(), connector.getProvider()])
          const adapter = await buildAdapter(provider)
          const estimate = await kit.estimateSwap({
            from: { adapter, chain: SWAP_CHAIN },
            tokenIn: from,
            tokenOut: to,
            amountIn: amount,
            config: { slippageBps },
          })
          if (id === requestId.current) setQuote({ key: quoteKey, estimate, account: address })
        } catch (error) {
          if (id !== requestId.current) return
          const raw = (error as { message?: string })?.message ?? ''
          setQuote({
            key: quoteKey,
            message: raw ? raw.slice(0, 160) : 'No quote is available for this amount right now.',
          })
        }
      })()
    }, 650)
    return () => clearTimeout(timer)
  }, [eligible, quoteKey, address, connector, from, to, amount, slippageBps, retryTick])

  const current = quote && quote.key === quoteKey ? quote : null
  const quoteStatus: 'idle' | 'loading' | 'ready' | 'error' = !eligible
    ? 'idle'
    : !current
      ? 'loading'
      : 'estimate' in current
        ? 'ready'
        : 'error'
  const estimate = current && 'estimate' in current && current.account === address ? current.estimate : null
  const ready = estimate !== null && quoteStatus === 'ready'
  const quoteError = current && 'message' in current ? current.message : ''

  const setMax = () => {
    const bal = fromBal.balance
    if (bal === undefined) return
    const max = from === 'USDC' ? (bal > USDC_GAS_BUFFER_RAW ? bal - USDC_GAS_BUFFER_RAW : 0n) : bal
    if (max > 0n) setAmount(formatUsdc(max))
  }

  const flip = () => {
    if (busy) return
    setFrom(to)
    setAmount('')
    setOutcome({ phase: 'idle' })
  }

  const onAmountChange = (value: string) => {
    const v = value.replace(',', '.').replace(/\s/g, '')
    if (AMOUNT_PATTERN.test(v)) {
      setAmount(v)
      if (outcome.phase === 'confirmed' || outcome.phase === 'failed') setOutcome({ phase: 'idle' })
    }
  }

  // The click on the enabled Swap button is the explicit confirmation. Called from nowhere else.
  const executeSwap = useCallback(async () => {
    if (locked.current || !ready || !address || !connector) return
    locked.current = true
    setOutcome({ phase: 'wallet' })
    try {
      const [kit, provider] = await Promise.all([getKit(), connector.getProvider()])
      const adapter = await buildAdapter(provider)
      const result = await kit.swap({
        from: { adapter, chain: SWAP_CHAIN },
        tokenIn: from,
        tokenOut: to,
        amountIn: amount,
        config: { slippageBps },
      })
      const hash = result.txHash as `0x${string}` | undefined
      if (!hash) throw new Error('The swap did not return a transaction hash.')
      setOutcome({ phase: 'confirming', hash })
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 })
      if (receipt.status === 'success') {
        setOutcome({ phase: 'confirmed', hash, amountOut: result.amountOut, tokenOut: to })
        setAmount('')
      } else {
        setOutcome({ phase: 'failed', hash, message: 'The network reverted this swap. No tokens were exchanged.' })
      }
      void queryClient.invalidateQueries({ queryKey: ['readContract'] })
      void queryClient.invalidateQueries({ queryKey: ['history'] })
    } catch (error) {
      if (isUserRejection(error)) {
        setOutcome({ phase: 'idle' })
      } else {
        const raw = (error as { message?: string })?.message ?? ''
        setOutcome({
          phase: 'failed',
          message: raw ? raw.slice(0, 200) : 'The swap could not be completed. Please try again.',
        })
      }
    } finally {
      locked.current = false
      setQuote(null)
      setRetryTick((t) => t + 1)
    }
  }, [ready, address, connector, from, to, amount, slippageBps, queryClient])

  if (!isConnected || !address) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <ConnectPrompt title="Connect to swap" body="Connect your wallet to swap between USDC and EURC on Arc Testnet." />
      </div>
    )
  }

  const outAmount = estimate?.estimatedOutput.amount
  const fees = estimate?.fees ?? []
  const rate = estimate && outAmount ? rateString(estimate.amountIn, outAmount) : null

  let cta = `Swap ${from} for ${to}`
  if (wrongNetwork) cta = `Switch to ${ARC_FACTS.name}`
  else if (!amount) cta = 'Enter an amount'
  else if (amountError) cta = 'Fix the amount'
  else if (quoteStatus === 'loading') cta = 'Getting quote…'
  else if (quoteStatus === 'error') cta = 'No quote available'
  else if (ready) cta = `Swap ${amount} ${from} for ${to}`

  const onCta = async () => {
    if (wrongNetwork) {
      try {
        await switchToArc()
      } catch {
        // User dismissed the switch prompt.
      }
      return
    }
    await executeSwap()
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <section className="card rounded-3xl p-5 sm:p-6">
        <div className="mb-5">
          <h1 className="display text-2xl font-bold">Swap</h1>
          <p className="mt-1 text-sm text-muted">Exchange USDC and EURC on {ARC_FACTS.name}.</p>
        </div>

        {!tokensConfigured && (
          <div className="mb-4">
            <InlineNotice tone="danger">
              EURC is not configured. Set <span className="mono">VITE_EURC_ADDRESS_ARC_TESTNET</span> and restart.
            </InlineNotice>
          </div>
        )}

        <div className="field rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold uppercase tracking-[0.08em]">You pay</span>
            <button
              onClick={setMax}
              disabled={busy || fromBal.balance === undefined}
              className="min-h-8 rounded-lg px-2 font-semibold tabular-nums text-accent hover:bg-accent/10 disabled:opacity-40"
            >
              {fromBal.isLoading ? 'Loading…' : `Balance ${fromBal.balance !== undefined ? formatUsdcDisplay(fromBal.balance) : '—'} · MAX`}
            </button>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <input
              inputMode="decimal"
              aria-label={`Amount of ${from} to swap`}
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
              disabled={busy}
              placeholder="0.00"
              autoComplete="off"
              className="display w-full min-w-0 bg-transparent text-4xl font-bold tabular-nums outline-none"
            />
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-sm font-semibold">
              <TokenIcon token={from} size={20} /> {from}
            </span>
          </div>
        </div>
        {amountError && <p className="mt-1.5 text-xs text-danger">{amountError}</p>}

        <div className="relative z-10 -my-3 flex justify-center">
          <button
            onClick={flip}
            disabled={busy}
            aria-label="Swap direction"
            className="flex size-11 items-center justify-center rounded-2xl border border-line bg-surface text-ink shadow-sm transition-transform hover:rotate-180 disabled:opacity-40"
          >
            <ArrowDownUp className="size-[18px]" />
          </button>
        </div>

        <div className="field rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold uppercase tracking-[0.08em]">You receive (estimate)</span>
            <span className="tabular-nums">
              Balance {toBal.balance !== undefined ? formatUsdcDisplay(toBal.balance) : '—'}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <div className="display min-h-[44px] w-full min-w-0 text-4xl font-bold tabular-nums">
              {quoteStatus === 'loading' ? (
                <Skeleton className="mt-1 h-9 w-32" />
              ) : outAmount ? (
                <span className={clsx('break-all', !ready && 'text-muted')}>{formatUsdcDisplay(toRaw6(outAmount), 2, 6)}</span>
              ) : (
                <span className="text-muted/50">0.00</span>
              )}
            </div>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-sm font-semibold">
              <TokenIcon token={to} size={20} /> {to}
            </span>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Max slippage</p>
          <div className="flex gap-2" role="radiogroup" aria-label="Maximum slippage">
            {SLIPPAGE_OPTIONS.map((o) => (
              <button
                key={o.bps}
                role="radio"
                aria-checked={slippageBps === o.bps}
                onClick={() => setSlippageBps(o.bps)}
                disabled={busy}
                className={clsx(
                  'min-h-9 flex-1 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50',
                  slippageBps === o.bps ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-muted hover:text-ink',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {(estimate || quoteStatus === 'error') && (
          <div className="mt-4 rounded-2xl border border-line bg-surface-2/60 px-4 py-1 text-sm">
            {estimate ? (
              <>
                {rate && (
                  <div className="flex justify-between gap-4 py-2.5">
                    <span className="text-muted">Rate</span>
                    <span className="font-medium tabular-nums">
                      1 {from} ≈ {rate} {to}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-line py-2.5">
                  <span className="text-muted">Minimum received</span>
                  <span className="font-medium tabular-nums">
                    {formatUsdcDisplay(toRaw6(estimate.stopLimit.amount), 2, 6)} {estimate.stopLimit.token}
                  </span>
                </div>
                {fees.map((f, i) => (
                  <div key={`${f.type}-${i}`} className="flex justify-between gap-4 border-t border-line py-2.5">
                    <span className="text-muted capitalize">{f.type} fee</span>
                    <span className="font-medium tabular-nums">
                      {formatUsdcDisplay(toRaw6(f.amount ?? '0'), 2, 6)} {f.token}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              quoteStatus === 'error' && (
                <div className="py-3 text-sm">
                  <p className="font-semibold text-danger">Could not get a quote</p>
                  <p className="mt-1 break-words text-muted">{quoteError}</p>
                  <button onClick={() => {
                      setQuote(null)
                      setRetryTick((t) => t + 1)
                    }} className="mt-2 font-semibold text-accent hover:underline">
                    Try again
                  </button>
                </div>
              )
            )}
          </div>
        )}

        {outcome.phase === 'wallet' && (
          <div className="mt-4">
            <InlineNotice>Approve the swap in your wallet. You may be asked to sign more than once.</InlineNotice>
          </div>
        )}
        {outcome.phase === 'confirming' && (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-line bg-surface-2/60 px-4 py-3 text-sm">
            <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
            <span>Waiting for network confirmation…</span>
            {outcome.hash && (
              <a href={txUrl(outcome.hash)} target="_blank" rel="noopener noreferrer" className="ml-auto text-accent hover:underline">
                <ExternalLink className="size-4" aria-label="View on Explorer" />
              </a>
            )}
          </div>
        )}
        {outcome.phase === 'confirmed' && (
          <div className="mt-4 rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-success">
              <CheckCircle2 className="size-4" aria-hidden /> Swap confirmed
              {outcome.amountOut ? ` · received ${formatUsdcDisplay(toRaw6(outcome.amountOut), 2, 6)} ${outcome.tokenOut}` : ''}
            </p>
            <a
              href={txUrl(outcome.hash)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              {shortAddress(outcome.hash, 10, 8)} · View on Explorer <ExternalLink className="size-3" aria-hidden />
            </a>
          </div>
        )}
        {outcome.phase === 'failed' && (
          <div className="mt-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-danger">
              <XCircle className="size-4" aria-hidden /> Swap failed
            </p>
            <p className="mt-1 break-words text-ink-2">{outcome.message}</p>
            {outcome.hash && (
              <a
                href={txUrl(outcome.hash)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                View on Explorer <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
        )}

        <Button
          size="lg"
          className="mt-4 w-full"
          onClick={() => void onCta()}
          loading={busy || isSwitching}
          disabled={!wrongNetwork && !ready}
        >
          {outcome.phase === 'wallet' ? 'Confirm in wallet…' : outcome.phase === 'confirming' ? 'Confirming…' : cta}
        </Button>

        <p className="mt-4 text-xs text-muted text-pretty">
          Swaps are routed through a swap service provider, either a third-party aggregator or Circle, which may vary by
          route and can change. Using it means you accept that provider&apos;s terms of service. Quotes are estimates and
          the final amount can differ within your slippage limit. This is {ARC_FACTS.name}: test tokens only.
        </p>
      </section>
    </div>
  )
}

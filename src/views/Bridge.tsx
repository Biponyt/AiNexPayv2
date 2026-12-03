import { useEffect, useMemo, useRef, useState } from 'react'
import { useAccount } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownUp, ChevronDown, Info } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { clsx } from 'clsx'
import type { BridgeEstimateResult } from '@circle-fin/app-kit'
import { useWallet } from '@/hooks/useWallet'
import {
  ARC_GAS_BUFFER_RAW,
  BRIDGE_CHAINS,
  buildAdapter,
  chainByKey,
  getKit,
  readNativeBalance,
  readUsdcBalance,
  txLink,
  walletProvider,
  type BridgeChainKey,
} from '@/lib/bridge'
import { resetBridgeRun, retryBridge, startBridge, useBridgeRun, type StepName } from '@/lib/bridgeRun'
import { formatUsdcDisplay } from '@/lib/format'
import { formatUsdc, parseUnitsExact } from '@/onchain-money'
import { BridgeProgress, type StepView } from '@/components/BridgeProgress'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { PendingBridges } from '@/components/PendingBridges'
import { Button, InlineNotice, Skeleton } from '@/components/ui'

const AMOUNT_PATTERN = /^\d*\.?\d{0,6}$/

type Quote = { key: string; estimate: BridgeEstimateResult } | { key: string; message: string }

function ChainSelect({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: BridgeChainKey
  onChange: (key: BridgeChainKey) => void
  disabled?: boolean
}) {
  return (
    <div className="relative">
      <label className="sr-only" htmlFor={`chain-${label}`}>
        {label} chain
      </label>
      <select
        id={`chain-${label}`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as BridgeChainKey)}
        className="min-h-11 w-full appearance-none rounded-xl border border-line bg-surface py-2 pl-3 pr-9 text-sm font-semibold outline-none focus:border-accent disabled:opacity-60"
      >
        {BRIDGE_CHAINS.map((c) => (
          <option key={c.key} value={c.key}>
            {c.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  )
}

export function Bridge() {
  const { address, isConnected } = useWallet()
  const { connector } = useAccount()
  const queryClient = useQueryClient()
  const run = useBridgeRun()

  const [fromKey, setFromKey] = useState<BridgeChainKey>('Arc_Testnet')
  const [toKey, setToKey] = useState<BridgeChainKey>('Base_Sepolia')
  const [amount, setAmount] = useState('')
  const [speed, setSpeed] = useState<'FAST' | 'SLOW'>('FAST')
  const [forward, setForward] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const requestId = useRef(0)

  const from = chainByKey(fromKey)
  const to = chainByKey(toKey)
  const active = run.phase === 'switching' || run.phase === 'running'
  const showRun = run.phase !== 'idle'

  const usdc = useQuery({
    queryKey: ['bridge-balance', 'usdc', from.chainId, address],
    queryFn: () => readUsdcBalance(from, address as `0x${string}`),
    enabled: Boolean(address),
    refetchInterval: 12_000,
  })
  const destGas = useQuery({
    queryKey: ['bridge-balance', 'native', to.chainId, address],
    queryFn: () => readNativeBalance(to, address as `0x${string}`),
    enabled: Boolean(address) && !forward,
    refetchInterval: 20_000,
  })
  const balance = usdc.data

  const parsed = useMemo(() => {
    if (!amount || amount === '.') return null
    try {
      return parseUnitsExact(amount, 6)
    } catch {
      return null
    }
  }, [amount])

  const gasBuffer = fromKey === 'Arc_Testnet' ? ARC_GAS_BUFFER_RAW : 0n
  const amountError = useMemo(() => {
    if (!amount) return null
    if (parsed === null) return 'Enter a valid amount.'
    if (parsed <= 0n) return 'Amount must be greater than 0.'
    if (balance === undefined) return null
    if (parsed > balance) return `Insufficient USDC on ${from.name}. You have ${formatUsdcDisplay(balance)} USDC.`
    if (gasBuffer > 0n && parsed + gasBuffer > balance) return 'Keep about 0.05 USDC for gas. Arc fees are paid in USDC.'
    return null
  }, [amount, parsed, balance, from.name, gasBuffer])

  const valid = parsed !== null && parsed > 0n && !amountError && balance !== undefined
  const eligible = valid && Boolean(address) && Boolean(connector) && fromKey !== toKey
  const quoteKey = `${address}:${fromKey}:${toKey}:${amount}:${speed}:${forward}`

  // Read-only fee quote. Never sends anything.
  useEffect(() => {
    if (!eligible || !connector) return
    const id = ++requestId.current
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [kit, raw] = await Promise.all([getKit(), connector.getProvider()])
          const adapter = await buildAdapter(walletProvider(raw))
          const estimate = await kit.estimateBridge({
            from: { adapter, chain: fromKey },
            to: forward ? { adapter, chain: toKey, useForwarder: true } : { adapter, chain: toKey },
            amount,
            config: { transferSpeed: speed },
          })
          if (id === requestId.current) setQuote({ key: quoteKey, estimate })
        } catch (error) {
          if (id !== requestId.current) return
          const raw = (error as { message?: string })?.message ?? ''
          setQuote({ key: quoteKey, message: raw ? raw.slice(0, 160) : 'Fee quote unavailable.' })
        }
      })()
    }, 700)
    return () => clearTimeout(timer)
  }, [eligible, quoteKey, connector, fromKey, toKey, amount, speed, forward, retryTick])

  const current = quote && quote.key === quoteKey ? quote : null
  const quoteLoading = eligible && !current
  const estimate = current && 'estimate' in current ? current.estimate : null
  const quoteError = current && 'message' in current ? current.message : ''

  const setFrom = (key: BridgeChainKey) => {
    if (key === toKey) setToKey(fromKey)
    setFromKey(key)
    setAmount('')
  }
  const setTo = (key: BridgeChainKey) => {
    if (key === fromKey) setFromKey(toKey)
    setToKey(key)
  }
  const flip = () => {
    setFromKey(toKey)
    setToKey(fromKey)
    setAmount('')
  }

  const setMax = () => {
    if (balance === undefined) return
    const max = balance > gasBuffer ? balance - gasBuffer : 0n
    if (max > 0n) setAmount(formatUsdc(max))
  }

  const noDestGas = !forward && destGas.data === 0n

  const onBridge = async () => {
    if (!connector || !address || !valid) return
    resetBridgeRun()
    await startBridge({
      account: address,
      rawProvider: await connector.getProvider(),
      from: fromKey,
      to: toKey,
      amount,
      speed,
      forward,
    })
    void queryClient.invalidateQueries({ queryKey: ['bridge-balance'] })
    void queryClient.invalidateQueries({ queryKey: ['readContract'] })
    void queryClient.invalidateQueries({ queryKey: ['history'] })
  }

  const onRetry = async () => {
    if (!connector) return
    await retryBridge(await connector.getProvider())
    void queryClient.invalidateQueries({ queryKey: ['bridge-balance'] })
    void queryClient.invalidateQueries({ queryKey: ['readContract'] })
  }

  // Progress for the transfer that is (or just was) running.
  const runFrom = run.from ? chainByKey(run.from) : from
  const runTo = run.to ? chainByKey(run.to) : to
  const steps: StepView[] = useMemo(() => {
    const defs: { id: StepName; label: string; chain: typeof runFrom }[] = [
      { id: 'approve', label: 'Approve USDC', chain: runFrom },
      { id: 'burn', label: `Burn on ${runFrom.name}`, chain: runFrom },
      { id: 'fetchAttestation', label: 'Circle attestation', chain: runFrom },
      { id: 'mint', label: run.mode === 'forwarder' ? `Circle delivers to ${runTo.name}` : `Mint on ${runTo.name}`, chain: runTo },
    ]
    const firstOpen = defs.findIndex((d) => !run.done[d.id])
    return defs.map((d, i) => {
      const hash = run.done[d.id]?.txHash
      let state: StepView['state'] = 'todo'
      if (run.done[d.id]) state = 'done'
      else if (run.phase === 'error' && run.failedStep === d.id) state = 'error'
      else if (run.phase === 'error' && i === firstOpen && !run.failedStep) state = 'error'
      else if (run.phase === 'running' && i === firstOpen) state = 'active'
      return { id: d.id, label: d.label, state, href: hash ? txLink(d.chain, hash) : undefined }
    })
  }, [run, runFrom, runTo])

  if (!isConnected || !address) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <ConnectPrompt title="Connect to bridge USDC" body="Connect your wallet to move USDC between Arc Testnet and other testnets with Circle's CCTP." />
      </div>
    )
  }

  const gasRows = (estimate?.gasFees ?? []).map((g) => ({
    name: g.name,
    text: g.fees ? `≈ ${g.fees.fee} ${g.token}` : 'Estimated at signing',
    chain: g.blockchain,
  }))
  const feeRows = (estimate?.fees ?? []).map((f) => ({
    name: f.type === 'forwarder' ? 'Forwarding fee' : f.type === 'provider' ? (speed === 'FAST' ? 'Fast transfer fee' : 'Protocol fee') : 'Service fee',
    text: f.amount ? `${f.amount} ${f.token}` : 'Set at signing',
  }))

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <section className="card rounded-3xl p-5 sm:p-6">
        <div className="mb-5">
          <h1 className="display text-2xl font-bold">Bridge USDC</h1>
          <p className="mt-1 text-sm text-muted">Move USDC across testnets with Circle&apos;s native CCTP: burn on one chain, mint on another.</p>
        </div>

        {!showRun && (
          <>
            <div className="field rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-semibold uppercase tracking-[0.08em]">From</span>
                <button
                  onClick={setMax}
                  disabled={active || balance === undefined}
                  className="min-h-8 rounded-lg px-2 font-semibold tabular-nums text-accent hover:bg-accent/10 disabled:opacity-40"
                >
                  {usdc.isLoading ? 'Loading…' : `Balance ${balance !== undefined ? formatUsdcDisplay(balance) : '—'} · MAX`}
                </button>
              </div>
              <div className="mt-2">
                <ChainSelect label="From" value={fromKey} onChange={setFrom} />
              </div>
              <div className="mt-3 flex items-center gap-3">
                <input
                  inputMode="decimal"
                  aria-label="Amount of USDC to bridge"
                  value={amount}
                  onChange={(e) => {
                    const v = e.target.value.replace(',', '.').replace(/\s/g, '')
                    if (AMOUNT_PATTERN.test(v)) setAmount(v)
                  }}
                  placeholder="0.00"
                  autoComplete="off"
                  className="display w-full min-w-0 bg-transparent text-4xl font-bold tabular-nums outline-none"
                />
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-sm font-semibold">
                  <TokenUSDC variant="branded" size={20} /> USDC
                </span>
              </div>
            </div>
            {amountError && <p className="mt-1.5 text-xs text-danger">{amountError}</p>}

            <div className="relative z-10 -my-3 flex justify-center">
              <button
                onClick={flip}
                aria-label="Reverse direction"
                className="flex size-11 items-center justify-center rounded-2xl border border-line bg-surface shadow-sm transition-transform hover:rotate-180"
              >
                <ArrowDownUp className="size-[18px]" />
              </button>
            </div>

            <div className="field rounded-2xl p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">To</p>
              <div className="mt-2">
                <ChainSelect label="To" value={toKey} onChange={setTo} />
              </div>
              <p className="mt-3 text-xs text-muted text-pretty">
                USDC arrives at your own address{' '}
                <span className="mono">
                  {address.slice(0, 6)}…{address.slice(-4)}
                </span>{' '}
                on {to.name}.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Transfer speed">
              {(
                [
                  ['FAST', 'Fast', 'Seconds, small fee'],
                  ['SLOW', 'Standard', 'About 15 to 20 min'],
                ] as const
              ).map(([id, title, sub]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={speed === id}
                  onClick={() => setSpeed(id)}
                  className={clsx(
                    'rounded-xl border px-3 py-2.5 text-left transition-colors',
                    speed === id ? 'border-accent bg-accent/10' : 'border-line bg-surface-2 hover:bg-ink/5',
                  )}
                >
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-[11px] text-muted">{sub}</span>
                </button>
              ))}
            </div>

            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2 px-3 py-3">
              <input
                type="checkbox"
                checked={forward}
                onChange={(e) => setForward(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-[rgb(var(--accent))]"
              />
              <span className="text-sm">
                <span className="font-semibold">Auto-complete on destination</span>
                <span className="mt-0.5 block text-xs text-muted text-pretty">
                  Circle&apos;s Forwarding Service mints for you, so you do not need gas on {to.name}. Adds a forwarding fee.
                </span>
              </span>
            </label>

            {noDestGas && (
              <div className="mt-3">
                <InlineNotice tone="warn">
                  You have no {to.nativeSymbol} on {to.name} to pay the mint gas. Turn on auto-complete, or fund that wallet first.
                </InlineNotice>
              </div>
            )}

            {(quoteLoading || estimate || quoteError) && (
              <div className="mt-4 rounded-2xl border border-line bg-surface-2/60 px-4 py-1 text-sm">
                {quoteLoading ? (
                  <div className="space-y-2 py-3">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                ) : estimate ? (
                  <>
                    {gasRows.map((r) => (
                      <div key={`${r.name}-${r.chain}`} className="flex justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
                        <span className="text-muted">{r.name} gas</span>
                        <span className="text-right font-medium tabular-nums">{r.text}</span>
                      </div>
                    ))}
                    {feeRows.map((r) => (
                      <div key={r.name} className="flex justify-between gap-4 border-t border-line py-2.5">
                        <span className="text-muted">{r.name}</span>
                        <span className="text-right font-medium tabular-nums">{r.text}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <div className="py-3">
                    <p className="font-semibold">Fee quote unavailable</p>
                    <p className="mt-1 break-words text-xs text-muted">{quoteError}</p>
                    <button
                      onClick={() => {
                        setQuote(null)
                        setRetryTick((t) => t + 1)
                      }}
                      className="mt-1 text-xs font-semibold text-accent hover:underline"
                    >
                      Try again
                    </button>
                  </div>
                )}
              </div>
            )}

            <Button size="lg" className="mt-4 w-full" onClick={() => void onBridge()} disabled={!valid || fromKey === toKey || quoteLoading}>
              {!amount ? 'Enter an amount' : amountError ? 'Fix the amount' : `Bridge ${amount} USDC to ${to.name}`}
            </Button>

            <p className="mt-4 flex gap-2 text-xs text-muted text-pretty">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Your wallet will ask to switch networks and sign an approval and a burn
              {forward ? '.' : `, then a mint on ${to.name}.`} Testnet USDC only.
            </p>
          </>
        )}

        {showRun && (
          <div>
            <p className="mb-4 text-sm">
              <span className="font-semibold tabular-nums">{run.amount} USDC</span>
              <span className="text-muted">
                {' '}
                from {runFrom.name} to {runTo.name} ·{' '}
                {run.mode === 'forwarder' ? 'Forwarding Service' : 'Native CCTP'}
              </span>
            </p>

            <BridgeProgress steps={steps} />

            {run.phase === 'switching' && <p className="mt-4 text-sm text-muted">Approve the network switch in your wallet…</p>}
            {run.phase === 'running' && (
              <p className="mt-4 text-sm text-muted text-pretty">
                Keep this page open and confirm each prompt in your wallet. Progress updates as each step completes onchain.
              </p>
            )}

            {run.phase === 'success' && (
              <div className="mt-4 rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
                <p className="font-semibold text-success">
                  Bridge complete. {run.amount} USDC sent to {runTo.name}.
                </p>
              </div>
            )}

            {run.phase === 'error' && (
              <div className="mt-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm">
                <p className="font-semibold text-danger">Transfer interrupted</p>
                <p className="mt-1 break-words text-ink-2">{run.error}</p>
                {run.burnTx && (
                  <p className="mt-1 text-xs text-muted text-pretty">
                    Your USDC was burned on {runFrom.name} and is not lost. Resume below, or finish later from Your transfers.
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 flex gap-2">
              {run.phase === 'error' && run.result && (
                <Button size="lg" className="flex-1" onClick={() => void onRetry()}>
                  Resume from failed step
                </Button>
              )}
              {(run.phase === 'success' || run.phase === 'error') && (
                <Button size="lg" variant="secondary" className="flex-1" onClick={resetBridgeRun}>
                  {run.phase === 'success' ? 'New transfer' : 'Back'}
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      <PendingBridges address={address} />
    </div>
  )
}

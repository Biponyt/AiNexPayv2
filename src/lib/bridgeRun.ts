import { useSyncExternalStore } from 'react'
import type { BridgeResult } from '@circle-fin/app-kit'
import { addBridgeRecord, updateBridgeRecord } from './bridgeStore'
import { buildAdapter, chainByKey, getKit, switchWalletChain, walletProvider, type BridgeChainKey } from './bridge'
import { isUserRejection } from './format'

export type StepName = 'approve' | 'burn' | 'fetchAttestation' | 'mint'

export interface BridgeRun {
  phase: 'idle' | 'switching' | 'running' | 'success' | 'error'
  account?: `0x${string}`
  from?: BridgeChainKey
  to?: BridgeChainKey
  amount?: string
  mode?: 'native' | 'forwarder'
  /** Steps the SDK has reported as finished, with their transaction hashes. */
  done: Partial<Record<StepName, { txHash?: string }>>
  burnTx?: `0x${string}`
  failedStep?: string
  error?: string
  /** Kept so a soft failure can resume from the failed step instead of starting over. */
  result?: BridgeResult
}

export interface StartParams {
  account: `0x${string}`
  rawProvider: unknown
  from: BridgeChainKey
  to: BridgeChainKey
  amount: string
  speed: 'FAST' | 'SLOW'
  forward: boolean
}

const IDLE: BridgeRun = { phase: 'idle', done: {} }
let run: BridgeRun = IDLE
const listeners = new Set<() => void>()

function set(next: BridgeRun) {
  run = next
  listeners.forEach((l) => l())
}
const patch = (p: Partial<BridgeRun>) => set({ ...run, ...p })

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useBridgeRun = () => useSyncExternalStore(subscribe, () => run, () => run)

export const resetBridgeRun = () => {
  if (run.phase === 'switching' || run.phase === 'running') return
  set(IDLE)
}

let listening = false

interface StepPayload {
  values?: { txHash?: string; transactionHash?: string; state?: string }
}

/** Records the burn the moment it lands, so an interrupted transfer can be finished later. */
async function ensureListeners() {
  if (listening) return
  listening = true
  const kit = await getKit()
  const handle = (name: StepName) => (payload: unknown) => {
    const values = (payload as StepPayload).values
    const txHash = values?.txHash ?? values?.transactionHash
    if (values?.state === 'error') return
    patch({ done: { ...run.done, [name]: { txHash } } })
    if (name === 'burn' && txHash && run.account && run.from && run.to && run.amount && run.mode) {
      patch({ burnTx: txHash as `0x${string}` })
      addBridgeRecord({
        burnTx: txHash as `0x${string}`,
        account: run.account,
        from: run.from,
        to: run.to,
        amount: run.amount,
        mode: run.mode,
        status: 'pending',
        createdAt: Date.now(),
      })
    }
  }
  const on = kit.on.bind(kit) as (event: string, handler: (payload: unknown) => void) => void
  on('bridge.approve', handle('approve'))
  on('bridge.burn', handle('burn'))
  on('bridge.fetchAttestation', handle('fetchAttestation'))
  on('bridge.mint', handle('mint'))
}

function describeFailure(result: BridgeResult): { step?: string; message: string } {
  const failed = result.steps.find((s) => s.state === 'error')
  const raw = failed?.errorMessage ?? (failed?.error as { message?: string } | undefined)?.message
  return { step: failed?.name, message: raw ? String(raw).slice(0, 220) : 'The transfer stopped before it finished.' }
}

function settle(result: BridgeResult) {
  const done: BridgeRun['done'] = { ...run.done }
  for (const s of result.steps) {
    if (s.state === 'success') done[s.name as StepName] = { txHash: s.txHash ?? done[s.name as StepName]?.txHash }
  }
  const burnTx = (done.burn?.txHash ?? run.burnTx) as `0x${string}` | undefined
  if (result.state === 'success') {
    if (burnTx) updateBridgeRecord(burnTx, { status: 'completed', mintTx: done.mint?.txHash })
    set({ ...run, phase: 'success', done, burnTx, result, error: undefined, failedStep: undefined })
    return
  }
  const { step, message } = describeFailure(result)
  const cancelled = /reject|denied|cancel/i.test(message)
  if (cancelled && !burnTx) {
    set({ ...IDLE })
    return
  }
  set({ ...run, phase: 'error', done, burnTx, result, failedStep: step, error: message })
}

function fail(error: unknown) {
  if (isUserRejection(error) && !run.burnTx) {
    set({ ...IDLE })
    return
  }
  const raw = (error as { message?: string })?.message ?? ''
  patch({ phase: 'error', error: raw ? raw.slice(0, 220) : 'The transfer could not be completed.' })
}

/** Runs a native CCTP transfer. Call only from the user's click on the Bridge button. */
export async function startBridge(p: StartParams) {
  if (run.phase === 'switching' || run.phase === 'running') return
  const mode = p.forward ? 'forwarder' : 'native'
  set({ phase: 'switching', account: p.account, from: p.from, to: p.to, amount: p.amount, mode, done: {} })
  try {
    await ensureListeners()
    const provider = walletProvider(p.rawProvider)
    await switchWalletChain(provider, chainByKey(p.from))
    const adapter = await buildAdapter(provider)
    const kit = await getKit()
    patch({ phase: 'running' })
    const result = await kit.bridge({
      from: { adapter, chain: p.from },
      to: p.forward ? { adapter, chain: p.to, useForwarder: true } : { adapter, chain: p.to },
      amount: p.amount,
      config: { transferSpeed: p.speed },
    })
    settle(result)
  } catch (error) {
    fail(error)
  }
}

/** Resumes a soft failure from the step that failed. Never re-runs completed steps. */
export async function retryBridge(rawProvider: unknown) {
  const result = run.result
  if (!result || run.phase !== 'error') return
  patch({ phase: 'running', error: undefined, failedStep: undefined })
  try {
    await ensureListeners()
    const provider = walletProvider(rawProvider)
    const adapter = await buildAdapter(provider)
    const kit = await getKit()
    const retried = await kit.retryBridge(result, { from: adapter, to: adapter })
    settle(retried)
  } catch (error) {
    fail(error)
  }
}

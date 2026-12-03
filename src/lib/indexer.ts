import { parseAbiItem } from 'viem'
import { EXPLORER_API, USDC_ADDRESS } from './arc'
import { publicClient } from './client'

/** A confirmed USDC Transfer event read from the chain (never generated locally). */
export interface IndexedTransfer {
  hash: `0x${string}`
  logIndex: number
  from: `0x${string}`
  to: `0x${string}`
  /** Raw 6-decimal integer. */
  amount: bigint
  /** ms since epoch */
  timestamp: number
  blockNumber: bigint
}

export interface TransferPage {
  items: IndexedTransfer[]
  /** Cursor for the next explorer page, or null when there is no more history. */
  next: Record<string, string | number | null> | null
  source: 'explorer' | 'rpc'
}

interface BlockscoutAddress {
  hash: string
}

interface BlockscoutTransfer {
  transaction_hash: string
  log_index: number
  from: BlockscoutAddress
  to: BlockscoutAddress
  total: { value: string | null }
  timestamp: string | null
  block_number: number
  token: { address_hash: string } | null
}

interface BlockscoutResponse {
  items: BlockscoutTransfer[]
  next_page_params: Record<string, string | number | null> | null
}

const PAGE_TIMEOUT_MS = 12_000

async function fetchExplorerPage(
  address: string,
  cursor: Record<string, string | number | null> | null,
): Promise<TransferPage> {
  const params = new URLSearchParams({ type: 'ERC-20', token: USDC_ADDRESS })
  if (cursor) {
    for (const [k, v] of Object.entries(cursor)) {
      if (v !== null && v !== undefined) params.set(k, String(v))
    }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS)
  try {
    const res = await fetch(`${EXPLORER_API}/addresses/${address}/token-transfers?${params.toString()}`, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`Explorer responded with ${res.status}`)
    const json = (await res.json()) as BlockscoutResponse
    const items: IndexedTransfer[] = []
    for (const t of json.items ?? []) {
      if (!t.total?.value || !t.timestamp) continue
      if (t.token && t.token.address_hash.toLowerCase() !== USDC_ADDRESS.toLowerCase()) continue
      items.push({
        hash: t.transaction_hash as `0x${string}`,
        logIndex: t.log_index,
        from: t.from.hash as `0x${string}`,
        to: t.to.hash as `0x${string}`,
        amount: BigInt(t.total.value),
        timestamp: new Date(t.timestamp).getTime(),
        blockNumber: BigInt(t.block_number),
      })
    }
    return { items, next: json.next_page_params ?? null, source: 'explorer' }
  } finally {
    clearTimeout(timer)
  }
}

const TRANSFER_EVENT = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)')
const RPC_LOOKBACK_BLOCKS = 9_000n
const RPC_MAX_ITEMS = 40

/** Fallback when the explorer API is unreachable: scans recent Transfer logs straight from the RPC node. */
export async function fetchRpcRecent(address: `0x${string}`): Promise<TransferPage> {
  const head = await publicClient.getBlockNumber()
  const fromBlock = head > RPC_LOOKBACK_BLOCKS ? head - RPC_LOOKBACK_BLOCKS : 0n
  const [sent, received] = await Promise.all([
    publicClient.getLogs({ address: USDC_ADDRESS, event: TRANSFER_EVENT, args: { from: address }, fromBlock, toBlock: head }),
    publicClient.getLogs({ address: USDC_ADDRESS, event: TRANSFER_EVENT, args: { to: address }, fromBlock, toBlock: head }),
  ])
  const seen = new Set<string>()
  const logs = [...sent, ...received]
    .filter((l) => {
      const key = `${l.transactionHash}:${l.logIndex}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => (a.blockNumber === b.blockNumber ? b.logIndex - a.logIndex : Number(b.blockNumber - a.blockNumber)))
    .slice(0, RPC_MAX_ITEMS)

  const blockNumbers = [...new Set(logs.map((l) => l.blockNumber))]
  const stamps = new Map<bigint, number>()
  await Promise.all(
    blockNumbers.map(async (n) => {
      const block = await publicClient.getBlock({ blockNumber: n })
      stamps.set(n, Number(block.timestamp) * 1000)
    }),
  )

  const items: IndexedTransfer[] = logs.map((l) => ({
    hash: l.transactionHash,
    logIndex: l.logIndex,
    from: l.args.from as `0x${string}`,
    to: l.args.to as `0x${string}`,
    amount: l.args.value as bigint,
    timestamp: stamps.get(l.blockNumber) ?? 0,
    blockNumber: l.blockNumber,
  }))
  return { items, next: null, source: 'rpc' }
}

export async function fetchTransfers(
  address: `0x${string}`,
  cursor: Record<string, string | number | null> | null,
): Promise<TransferPage> {
  try {
    return await fetchExplorerPage(address, cursor)
  } catch (explorerError) {
    if (cursor) throw explorerError
    return fetchRpcRecent(address)
  }
}

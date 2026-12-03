import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { fetchTransfers, type TransferPage } from '@/lib/indexer'
import { useLocalTxs, type TxStatus } from '@/lib/txStore'

export interface HistoryItem {
  id: string
  hash: `0x${string}`
  from: `0x${string}`
  to: `0x${string}`
  amount: bigint
  timestamp: number
  status: TxStatus
  direction: 'sent' | 'received'
  /** 'chain' rows come from indexed onchain Transfer events; 'local' rows were submitted from this browser. */
  origin: 'chain' | 'local'
  note?: string
}

type Cursor = Record<string, string | number | null> | null

/**
 * Real USDC transfer history for an address: indexed Transfer events from the explorer
 * (RPC log scan as fallback), merged with transactions submitted from this browser so
 * pending and failed attempts stay visible.
 */
export function useHistory(address: `0x${string}` | undefined) {
  const localTxs = useLocalTxs()

  const query = useInfiniteQuery({
    queryKey: ['history', address?.toLowerCase()],
    enabled: Boolean(address),
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam }): Promise<TransferPage> => fetchTransfers(address as `0x${string}`, pageParam),
    getNextPageParam: (last: TransferPage): Cursor => last.next,
    refetchInterval: 15_000,
    retry: 2,
    staleTime: 5_000,
  })

  const items = useMemo<HistoryItem[]>(() => {
    if (!address) return []
    const me = address.toLowerCase()
    const chainItems: HistoryItem[] = []
    const chainHashes = new Set<string>()
    for (const page of query.data?.pages ?? []) {
      for (const t of page.items) {
        chainHashes.add(t.hash.toLowerCase())
        chainItems.push({
          id: `${t.hash}:${t.logIndex}`,
          hash: t.hash,
          from: t.from,
          to: t.to,
          amount: t.amount,
          timestamp: t.timestamp,
          status: 'confirmed',
          direction: t.from.toLowerCase() === me ? 'sent' : 'received',
          origin: 'chain',
        })
      }
    }
    const local: HistoryItem[] = localTxs
      .filter((t) => (t.from.toLowerCase() === me || t.to.toLowerCase() === me) && !chainHashes.has(t.hash.toLowerCase()))
      .map((t) => ({
        id: `local:${t.hash}`,
        hash: t.hash,
        from: t.from,
        to: t.to,
        amount: BigInt(t.amount),
        timestamp: t.timestamp,
        status: t.status,
        direction: t.from.toLowerCase() === me ? 'sent' : 'received',
        origin: 'local',
        note: t.note,
      }))
    const seen = new Set<string>()
    return [...local, ...chainItems]
      .filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
      .sort((a, b) => b.timestamp - a.timestamp)
  }, [address, query.data, localTxs])

  const source = query.data?.pages[0]?.source

  return {
    items,
    source,
    isLoading: query.isLoading,
    isError: query.isError && items.length === 0,
    isRefetching: query.isFetching && !query.isLoading && !query.isFetchingNextPage,
    isFetchingMore: query.isFetchingNextPage,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    refresh: () => query.refetch(),
    chainLoaded: Boolean(query.data),
    pages: query.data?.pages,
  }
}

import { createPublicClient, http } from 'viem'
import { arcTestnet } from '@/config'
import { ARC_FACTS } from './arc'

/** Read-only Arc Testnet client used outside React (indexer, receipt tracking). */
export const publicClient = createPublicClient({
  chain: arcTestnet,
  transport: http(ARC_FACTS.rpcUrls[0], { retryCount: 3, retryDelay: 400, timeout: 15_000 }),
})

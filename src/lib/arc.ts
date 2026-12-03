import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'
import { usdcDecimalsFor } from '@/onchain-money'

/** Arc Testnet chain id. The rest of the chain facts come from the verified registry. */
export const ARC_CHAIN_ID = 5042002 as const

export const ARC_FACTS = requireChain(ARC_CHAIN_ID)

const usdcFact = getUsdc(ARC_CHAIN_ID)
if (!usdcFact) throw new Error('USDC is not registered for Arc Testnet')

export const USDC_ADDRESS = usdcFact.address as `0x${string}`
export const USDC_DECIMALS_ARC = usdcDecimalsFor(ARC_CHAIN_ID)

export const txUrl = (hash: string) => buildTxExplorerUrl(ARC_CHAIN_ID, hash)
export const addressUrl = (address: string) => buildAddressExplorerUrl(ARC_CHAIN_ID, address)

/** Blockscout API behind the Arc Testnet explorer (same host as the explorer). */
export const EXPLORER_API = `${ARC_FACTS.explorerBase}/api/v2`

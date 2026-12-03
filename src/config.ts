/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig, type CreateConnectorFn } from 'wagmi'
import { mainnet } from 'wagmi/chains'
import { arcTestnet as viemArcTestnet } from 'viem/chains'
import { injected, walletConnect } from 'wagmi/connectors'
import { registerChain } from './tracing'
import { ARC_CHAIN_ID, ARC_FACTS } from './lib/arc'

/** Arc Testnet with RPC, explorer and gas currency taken from the verified onchain facts. */
export const arcTestnet = {
  ...viemArcTestnet,
  id: ARC_CHAIN_ID,
  name: ARC_FACTS.name,
  nativeCurrency: {
    name: ARC_FACTS.nativeCurrency.symbol,
    symbol: ARC_FACTS.nativeCurrency.symbol,
    decimals: ARC_FACTS.nativeCurrency.decimals,
  },
  rpcUrls: { default: { http: ARC_FACTS.rpcUrls } },
  blockExplorers: { default: { name: 'Arc Explorer', url: ARC_FACTS.explorerBase } },
} as const

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, ARC_FACTS.rpcUrls[0])

const walletConnectProjectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined

/** True when a WalletConnect project id is configured, so QR / mobile wallets are offered. */
export const walletConnectEnabled = Boolean(walletConnectProjectId)

const connectors: CreateConnectorFn[] = [injected()]
if (walletConnectProjectId) {
  connectors.push(
    walletConnect({
      projectId: walletConnectProjectId,
      showQrModal: false,
      metadata: {
        name: 'AiNexPayx',
        description: 'Send, receive and track USDC on Arc Testnet',
        url: typeof window !== 'undefined' ? window.location.origin : 'https://studio.arc.io',
        icons: [],
      },
    }),
  )
}

export const config = createConfig({
  chains: [arcTestnet, mainnet], // mainnet needed for ENS resolution
  connectors,
  transports: {
    [arcTestnet.id]: http(ARC_FACTS.rpcUrls[0]),
    [mainnet.id]: http(), // ENS resolution uses mainnet
  },
})

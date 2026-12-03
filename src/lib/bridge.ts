import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  erc20Abi,
  http,
  numberToHex,
  parseAbi,
  type Chain,
  type EIP1193Provider,
  type PublicClient,
} from 'viem'
import { getChain, getProtocolContractByName } from '@/onchain-facts'
import { buildAdapter, getKit } from './swap'
import type { BridgeRecord } from './bridgeStore'

export { buildAdapter, getKit }

/** Chain identifiers understood by Circle App Kit, paired with their onchain-facts chain id. */
const CCTP_TESTNETS = [
  [5042002, 'Arc_Testnet'],
  [11155111, 'Ethereum_Sepolia'],
  [84532, 'Base_Sepolia'],
  [421614, 'Arbitrum_Sepolia'],
  [43113, 'Avalanche_Fuji'],
  [80002, 'Polygon_Amoy_Testnet'],
  [11155420, 'Optimism_Sepolia'],
  [1301, 'Unichain_Sepolia'],
] as const

export type BridgeChainKey = (typeof CCTP_TESTNETS)[number][1]

export interface BridgeChain {
  key: BridgeChainKey
  chainId: number
  name: string
  /** CCTP domain id. */
  domain: number
  usdc: `0x${string}`
  nativeSymbol: string
  explorerBase: string
  viem: Chain
}

export const BRIDGE_CHAINS: BridgeChain[] = CCTP_TESTNETS.flatMap(([chainId, key]) => {
  const facts = getChain(chainId)
  if (!facts?.usdc || facts.cctpDomain === undefined) return []
  const viem = defineChain({
    id: chainId,
    name: facts.name,
    nativeCurrency: { name: facts.nativeCurrency.symbol, symbol: facts.nativeCurrency.symbol, decimals: facts.nativeCurrency.decimals },
    rpcUrls: { default: { http: facts.rpcUrls } },
    blockExplorers: { default: { name: 'Explorer', url: facts.explorerBase } },
    testnet: true,
  })
  return [
    {
      key,
      chainId,
      name: facts.name,
      domain: facts.cctpDomain,
      usdc: facts.usdc.address as `0x${string}`,
      nativeSymbol: facts.nativeCurrency.symbol,
      explorerBase: facts.explorerBase,
      viem,
    },
  ]
})

export const chainByKey = (key: BridgeChainKey): BridgeChain => {
  const chain = BRIDGE_CHAINS.find((c) => c.key === key)
  if (!chain) throw new Error(`Unsupported bridge chain ${key}`)
  return chain
}

export const txLink = (chain: BridgeChain, hash: string) => `${chain.explorerBase}/tx/${hash}`

/** Arc charges gas in USDC, so a USDC bridge from Arc keeps this much back (raw 6-decimal = 0.05 USDC). */
export const ARC_GAS_BUFFER_RAW = 50_000n

const clients = new Map<number, PublicClient>()

export function readClient(chain: BridgeChain): PublicClient {
  let client = clients.get(chain.chainId)
  if (!client) {
    client = createPublicClient({
      chain: chain.viem,
      transport: http(chain.viem.rpcUrls.default.http[0], { retryCount: 2, timeout: 15_000 }),
    })
    clients.set(chain.chainId, client)
  }
  return client
}

export async function readUsdcBalance(chain: BridgeChain, owner: `0x${string}`): Promise<bigint> {
  return readClient(chain).readContract({ address: chain.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [owner] })
}

export async function readNativeBalance(chain: BridgeChain, owner: `0x${string}`): Promise<bigint> {
  return readClient(chain).getBalance({ address: owner })
}

const isUnrecognizedChain = (error: unknown) => {
  const e = error as { code?: number; data?: { originalError?: { code?: number } } }
  return e?.code === 4902 || e?.data?.originalError?.code === 4902
}

/**
 * Wraps a wallet provider so switching to a chain the wallet does not know yet adds it first.
 * Without this a wallet missing the destination chain fails after the burn.
 */
export function withAddChainFallback(provider: EIP1193Provider, chains: readonly Chain[]): EIP1193Provider {
  const send = provider.request.bind(provider) as (args: { method: string; params?: unknown }) => Promise<unknown>
  const request = (async (args: { method: string; params?: unknown }) => {
    try {
      return await send(args)
    } catch (error) {
      if (args.method !== 'wallet_switchEthereumChain' || !isUnrecognizedChain(error)) throw error
      const [{ chainId }] = args.params as [{ chainId: string }]
      const chain = chains.find((c) => c.id === Number(chainId))
      if (!chain) throw error
      await send({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: numberToHex(chain.id),
            chainName: chain.name,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [...chain.rpcUrls.default.http],
            blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
          },
        ],
      })
      return send(args)
    }
  }) as EIP1193Provider['request']

  // A Proxy, not a spread: wallet providers are class instances.
  return new Proxy(provider, {
    get(target, prop) {
      if (prop === 'request') return request
      const value: unknown = Reflect.get(target, prop, target)
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
    },
  })
}

export function walletProvider(raw: unknown): EIP1193Provider {
  return withAddChainFallback(raw as EIP1193Provider, BRIDGE_CHAINS.map((c) => c.viem))
}

export async function switchWalletChain(provider: EIP1193Provider, chain: BridgeChain) {
  await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: numberToHex(chain.chainId) }] })
}

/* ---------------- Manual completion (native CCTP mint) ---------------- */

const IRIS_BASE = 'https://iris-api-sandbox.circle.com'

interface IrisMessage {
  message?: string
  attestation?: string
  status?: string
  forwardState?: string
}

export type IrisStatus =
  | { state: 'not_found' }
  | { state: 'pending' }
  | { state: 'ready'; message: `0x${string}`; attestation: `0x${string}` }
  | { state: 'forwarded' }

/** Looks up a burn in Circle's attestation service. */
export async function fetchIrisStatus(record: BridgeRecord): Promise<IrisStatus> {
  const from = chainByKey(record.from)
  const res = await fetch(`${IRIS_BASE}/v2/messages/${from.domain}?transactionHash=${record.burnTx}`, {
    headers: { accept: 'application/json' },
  })
  if (res.status === 404) return { state: 'not_found' }
  if (!res.ok) throw new Error(`Attestation service responded with ${res.status}`)
  const json = (await res.json()) as { messages?: IrisMessage[] }
  const msg = json.messages?.[0]
  if (!msg) return { state: 'not_found' }
  if (msg.forwardState === 'CONFIRMED') return { state: 'forwarded' }
  if (msg.status === 'complete' && msg.message && msg.attestation && msg.attestation !== 'PENDING') {
    return { state: 'ready', message: msg.message as `0x${string}`, attestation: msg.attestation as `0x${string}` }
  }
  return { state: 'pending' }
}

const transmitterAbi = parseAbi(['function receiveMessage(bytes message, bytes attestation) returns (bool success)'])

export type MintOutcome = { state: 'minted'; txHash: `0x${string}` } | { state: 'already_minted' } | { state: 'waiting' }

/** Submits the destination-chain mint for a burn using Circle's attestation. User signs in their wallet. */
export async function completeNativeMint(
  record: BridgeRecord,
  account: `0x${string}`,
  rawProvider: unknown,
): Promise<MintOutcome> {
  const status = await fetchIrisStatus(record)
  if (status.state !== 'ready') return { state: 'waiting' }

  const dest = chainByKey(record.to)
  const transmitter = getProtocolContractByName('MessageTransmitterV2', 'testnet')?.address as `0x${string}` | undefined
  if (!transmitter) throw new Error('CCTP message transmitter address is unavailable')

  const provider = walletProvider(rawProvider)
  const publicClient = readClient(dest)

  try {
    await publicClient.simulateContract({
      address: transmitter,
      abi: transmitterAbi,
      functionName: 'receiveMessage',
      args: [status.message, status.attestation],
      account,
    })
  } catch (error) {
    const text = JSON.stringify((error as { shortMessage?: string; message?: string }) ?? '') + String((error as Error)?.message ?? '')
    if (/nonce already used|already.?(received|minted)|used nonce/i.test(text)) return { state: 'already_minted' }
    throw error
  }

  await switchWalletChain(provider, dest)
  const wallet = createWalletClient({ account, chain: dest.viem, transport: custom(provider) })
  const hash = await wallet.writeContract({
    address: transmitter,
    abi: transmitterAbi,
    functionName: 'receiveMessage',
    args: [status.message, status.attestation],
    chain: dest.viem,
    account,
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 })
  if (receipt.status !== 'success') throw new Error('The mint transaction was reverted.')
  return { state: 'minted', txHash: hash }
}

import { useAccount, useDisconnect, useReadContract, useSwitchChain } from 'wagmi'
import { erc20Abi } from 'viem'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/arc'

/** Connected account plus whether the wallet sits on Arc Testnet. */
export function useWallet() {
  const { address, isConnected, isConnecting, isReconnecting, chainId, connector } = useAccount()
  const { disconnect } = useDisconnect()
  const { switchChainAsync, isPending: isSwitching } = useSwitchChain()

  const wrongNetwork = isConnected && chainId !== ARC_CHAIN_ID

  const switchToArc = async () => {
    await switchChainAsync({ chainId: ARC_CHAIN_ID })
  }

  return {
    address,
    isConnected,
    isConnecting: isConnecting || isReconnecting,
    chainId,
    connectorName: connector?.name,
    wrongNetwork,
    onArc: isConnected && chainId === ARC_CHAIN_ID,
    disconnect,
    switchToArc,
    isSwitching,
  }
}

/** USDC balance read straight from the ERC-20 contract (6-decimal view), regardless of wallet network. */
export function useUsdcBalance(address: `0x${string}` | undefined) {
  const query = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  })
  return {
    balance: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  }
}

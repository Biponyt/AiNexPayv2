import { useCallback, useRef, useState } from 'react'
import { useAccount, useSwitchChain, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/arc'
import { isUserRejection, parseOnchainError } from '@/lib/format'
import { addLocalTx } from '@/lib/txStore'
import { trackTx } from '@/lib/txTracker'

export type SendPhase = 'idle' | 'wallet' | 'pending' | 'confirmed' | 'failed'

export interface SendState {
  phase: SendPhase
  hash?: `0x${string}`
  to?: `0x${string}`
  amount?: bigint
  error?: string
}

/**
 * Submits a real ERC-20 transfer on the USDC contract. Success is only reported after the chain
 * returns a successful receipt. A ref lock blocks double submission.
 */
export function useSendUsdc() {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const queryClient = useQueryClient()
  const [state, setState] = useState<SendState>({ phase: 'idle' })
  const locked = useRef(false)

  const reset = useCallback(() => {
    if (locked.current) return
    setState({ phase: 'idle' })
  }, [])

  const send = useCallback(
    async (to: `0x${string}`, amount: bigint) => {
      if (locked.current || !address) return
      locked.current = true
      setState({ phase: 'wallet', to, amount })
      try {
        if (chainId !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })

        const hash = await writeContractAsync({
          address: USDC_ADDRESS,
          abi: erc20Abi,
          functionName: 'transfer',
          args: [to, amount],
          chainId: ARC_CHAIN_ID,
        })

        addLocalTx({ hash, from: address, to, amount: amount.toString(), status: 'pending', timestamp: Date.now() })
        setState({ phase: 'pending', hash, to, amount })

        const status = await trackTx(hash)
        if (status === 'confirmed') {
          setState({ phase: 'confirmed', hash, to, amount })
        } else {
          setState({
            phase: 'failed',
            hash,
            to,
            amount,
            error: 'The network reverted this transfer. No USDC was moved; only the network fee may have been charged.',
          })
        }
        void queryClient.invalidateQueries({ queryKey: ['history'] })
        void queryClient.invalidateQueries({ queryKey: ['readContract'] })
      } catch (error) {
        if (isUserRejection(error)) {
          setState({ phase: 'idle' })
        } else {
          setState({ phase: 'failed', to, amount, error: parseOnchainError(error) })
        }
      } finally {
        locked.current = false
      }
    },
    [address, chainId, switchChainAsync, writeContractAsync, queryClient],
  )

  return { state, send, reset, busy: state.phase === 'wallet' || state.phase === 'pending' }
}

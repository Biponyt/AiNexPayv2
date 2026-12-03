import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { useWallet } from '@/hooks/useWallet'
import { ARC_FACTS } from '@/lib/arc'
import { isUserRejection } from '@/lib/format'
import { Button } from './ui'

/** Shown when the wallet is connected to anything other than Arc Testnet. */
export function NetworkBanner() {
  const { wrongNetwork, switchToArc, isSwitching, chainId } = useWallet()
  const [failed, setFailed] = useState(false)
  if (!wrongNetwork) return null

  const onSwitch = async () => {
    setFailed(false)
    try {
      await switchToArc()
      toast.success(`Switched to ${ARC_FACTS.name}`)
    } catch (error) {
      if (!isUserRejection(error)) setFailed(true)
    }
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">Wrong network</p>
          <p className="text-ink-2">
            Your wallet is on chain {chainId}. AiNexPayx runs on {ARC_FACTS.name} (chain {ARC_FACTS.chainId}).
            {failed && ' Your wallet could not switch automatically. Add the network in your wallet, then try again.'}
          </p>
        </div>
      </div>
      <Button onClick={() => void onSwitch()} loading={isSwitching} className="shrink-0">
        Switch to {ARC_FACTS.name}
      </Button>
    </div>
  )
}

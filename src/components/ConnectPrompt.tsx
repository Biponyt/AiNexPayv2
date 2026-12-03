import { ShieldCheck, Wallet } from 'lucide-react'
import { walletConnectEnabled } from '@/config'
import { ConnectButton } from './Header'

export function ConnectPrompt({ title = 'Connect your wallet', body }: { title?: string; body?: string }) {
  return (
    <div className="card flex flex-col items-center gap-4 rounded-3xl px-6 py-12 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-accent/12 text-accent">
        <Wallet className="size-7" aria-hidden />
      </div>
      <div className="max-w-sm">
        <h2 className="display text-2xl font-bold text-balance">{title}</h2>
        <p className="mt-2 text-sm text-muted text-pretty">
          {body ??
            `Connect ${walletConnectEnabled ? 'MetaMask or any WalletConnect wallet' : 'MetaMask or another browser wallet'} to view your USDC balance and make payments on Arc Testnet.`}
        </p>
      </div>
      <ConnectButton label="Connect wallet" className="min-w-48" />
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="size-3.5" aria-hidden />
        We never ask for your private key or seed phrase.
      </p>
    </div>
  )
}

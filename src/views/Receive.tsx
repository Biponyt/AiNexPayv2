import { Check, Copy, ExternalLink, Share2 } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { useWallet } from '@/hooks/useWallet'
import { copyText, useCopy } from '@/hooks/useCopy'
import { addressUrl, ARC_FACTS, USDC_ADDRESS } from '@/lib/arc'
import { shortAddress } from '@/lib/format'
import { ConnectPrompt } from '@/components/ConnectPrompt'
import { Button } from '@/components/ui'

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  )
}

export function Receive() {
  const { address, isConnected } = useWallet()
  const { copied, copy } = useCopy('Address copied')
  const { copied: tokenCopied, copy: copyToken } = useCopy('Token address copied')

  if (!isConnected || !address) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <ConnectPrompt title="Connect to receive USDC" body="Connect your wallet to get your receiving address and QR code." />
      </div>
    )
  }

  const onShare = async () => {
    const text = `Send USDC on ${ARC_FACTS.name} (chain ${ARC_FACTS.chainId}) to my address:\n${address}`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'My AiNexPayx address', text })
        return
      } catch (error) {
        if ((error as { name?: string }).name === 'AbortError') return
      }
    }
    const ok = await copyText(text)
    if (ok) toast.success('Address and network details copied')
    else toast.error('Sharing is not available on this device.')
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="card flex flex-col items-center rounded-3xl p-5 sm:p-6">
        <h1 className="display text-2xl font-bold">Receive USDC</h1>
        <p className="mt-1 text-center text-sm text-muted">Scan or share your address to get paid.</p>

        <div className="mt-5 rounded-3xl bg-white p-4 shadow-sm">
          <QRCodeSVG value={address} size={208} level="M" bgColor="#ffffff" fgColor="#0d1b2f" marginSize={0} />
        </div>

        <p className="mono mt-5 w-full break-all rounded-2xl border border-line bg-surface-2 px-3.5 py-3 text-center text-[13px]">
          {address}
        </p>

        <div className="mt-4 grid w-full grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={() => void copy(address)}>
            {copied ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button size="lg" onClick={() => void onShare()}>
            <Share2 className="size-4" aria-hidden /> Share
          </Button>
        </div>
      </section>

      <div className="space-y-5">
        <section className="card rounded-3xl p-5 sm:p-6">
          <h2 className="display text-lg font-bold">Network</h2>
          <dl className="mt-2 divide-y divide-line">
            <InfoRow label="Network">{ARC_FACTS.name}</InfoRow>
            <InfoRow label="Chain ID">
              <span className="tabular-nums">{ARC_FACTS.chainId}</span>
            </InfoRow>
            <InfoRow label="Token">USDC (6 decimals)</InfoRow>
            <InfoRow label="USDC contract">
              <button
                onClick={() => void copyToken(USDC_ADDRESS)}
                className="mono inline-flex items-center gap-1.5 text-[12px] hover:text-accent"
                aria-label="Copy USDC contract address"
              >
                {shortAddress(USDC_ADDRESS, 8, 6)}
                {tokenCopied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
              </button>
            </InfoRow>
            <InfoRow label="Explorer">
              <a
                href={addressUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                View my address <ExternalLink className="size-3" aria-hidden />
              </a>
            </InfoRow>
          </dl>
        </section>

        <section className="card rounded-3xl p-5 sm:p-6">
          <h2 className="display text-lg font-bold">How to receive</h2>
          <ol className="mt-3 space-y-3 text-sm text-ink-2">
            {[
              'Share your address or let the sender scan the QR code.',
              `The sender must pay in USDC on ${ARC_FACTS.name}. Tokens sent on other networks will not arrive.`,
              'Incoming payments appear in your balance and History once confirmed.',
            ].map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/12 text-xs font-bold text-accent">
                  {i + 1}
                </span>
                <span className="text-pretty">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted">
            Need test USDC?{' '}
            <a
              href="https://faucet.circle.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent hover:underline"
            >
              Open the Circle faucet
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  )
}

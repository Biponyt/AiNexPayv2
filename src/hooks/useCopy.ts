import { useCallback, useState } from 'react'
import { toast } from 'sonner'

/** Copies text with a clipboard fallback for older mobile browsers. Returns whether it succeeded. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const el = document.createElement('textarea')
      el.value = text
      el.setAttribute('readonly', '')
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(el)
      return ok
    } catch {
      return false
    }
  }
}

export function useCopy(label = 'Copied') {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(
    async (text: string) => {
      const ok = await copyText(text)
      if (ok) {
        setCopied(true)
        toast.success(label)
        setTimeout(() => setCopied(false), 1600)
      } else {
        toast.error('Copy failed. Select the text and copy it manually.')
      }
    },
    [label],
  )
  return { copied, copy }
}

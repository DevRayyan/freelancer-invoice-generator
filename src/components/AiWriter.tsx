import { useEffect, useRef, useState } from 'react'
import { draftMessage, type MessageKind } from '../lib/ai'
import type { Invoice } from '../lib/invoice'
import { Card } from './Fields'

const KINDS: { id: MessageKind; label: string }[] = [
  { id: 'send', label: 'Email to send this invoice' },
  { id: 'reminder', label: 'Payment reminder' },
  { id: 'thanks', label: 'Thank-you after payment' },
]

export default function AiWriter({ inv, aiKey, model }: { inv: Invoice; aiKey: string; model: string }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<MessageKind | ''>('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])

  if (!aiKey) return null

  async function run(kind: MessageKind) {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(kind)
    setError('')
    try {
      setText(await draftMessage(aiKey, model, kind, inv, ctl.signal))
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(err instanceof Error ? err.message : 'Could not write the message.')
    } finally {
      if (abort.current === ctl) setBusy('')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <Card title="Write the email with AI" hint="Uses only what is on this invoice. Check it before you send.">
      <div className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className="btn-ghost !px-3 !py-2" onClick={() => run(k.id)} disabled={Boolean(busy)}>
            {busy === k.id ? 'Writing…' : k.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {text && (
        <div>
          <label htmlFor="ai-text" className="sr-only">
            Draft message
          </label>
          <textarea id="ai-text" value={text} onChange={(e) => setText(e.target.value)} rows={9} className="field" />
          <div className="mt-2 flex justify-end">
            <button type="button" className="btn-primary !px-4 !py-2" onClick={copy}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
    </Card>
  )
}

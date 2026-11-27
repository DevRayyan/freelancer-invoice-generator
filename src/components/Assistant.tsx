import { useEffect, useRef, useState } from 'react'
import { applyReply, askAssistant, type AssistantTurn } from '../lib/assistant'
import { toDateInput, type Invoice } from '../lib/invoice'
import { CHAT_KEY, MAX_SAVED, parseBubbles, type Bubble } from '../lib/chatStore'
import { readStorage, writeStorage } from '../lib/storage'

interface Props {
  inv: Invoice
  update: (patch: Partial<Invoice>) => void
  aiKey: string
  model: string
  /** Saves the invoice as a PDF. Called when the person asks the assistant to download it. */
  onDownload: () => void
}

const GREETING: Bubble = {
  role: 'assistant',
  text: 'Tell me about the job in your own words, in English or Roman Urdu, and I will fill in the invoice. You can also say "clear the invoice", "new invoice" or "download it as PDF".',
}

export default function Assistant({ inv, update, aiKey, model, onDownload }: Props) {
  // The greeting is always shown first and is not part of the saved chat.
  const [bubbles, setBubbles] = useState<Bubble[]>(() => parseBubbles(readStorage(CHAT_KEY)))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [bubbles.length, busy])
  // Keep the chat across reloads.
  useEffect(() => {
    writeStorage(CHAT_KEY, bubbles.length ? JSON.stringify(bubbles.slice(-MAX_SAVED)) : null)
  }, [bubbles])

  if (!aiKey) return null

  async function send(textIn?: string) {
    const message = (textIn ?? draft).trim()
    if (!message || busy) return
    setDraft('')
    // What the model remembers: the plain chat text, without the "done ..." notes and without errors.
    const history: AssistantTurn[] = bubbles.filter((b) => !b.error).map((b) => ({ role: b.role, content: b.text }))
    setBubbles((b) => [...b, { role: 'user', text: message }])
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    try {
      const r = await askAssistant(aiKey, model, history, message, inv, toDateInput(new Date()), ctl.signal)
      const result = applyReply(inv, r)
      if (result.next !== inv) update(result.next)
      setBubbles((b) => [...b, { role: 'assistant', text: r.reply, changes: result.changes, notice: result.notice }])
      // Wait a moment so the preview shows the new values before the print dialog reads the page.
      if (result.download) setTimeout(onDownload, 400)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setBubbles((b) => [...b, { role: 'assistant', text: err instanceof Error ? err.message : 'Something went wrong. Try again.', error: true }])
      }
    } finally {
      if (abort.current === ctl) setBusy(false)
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  return (
    <section className="card overflow-hidden border-brand-200 bg-brand-50/40" aria-label="Fill the invoice by chatting">
      <div className="px-4 pb-1 pt-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight">Fill it by chatting</h2>
          {bubbles.length > 0 && (
            <button type="button" className="btn-quiet" onClick={() => setBubbles([])} disabled={busy}>
              Clear chat
            </button>
          )}
        </div>
        <p className="mt-0.5 text-sm text-gray-600">Describe the job, the client and the price. Check the invoice on the right, it updates as we talk.</p>
      </div>

      <div className="max-h-72 space-y-2.5 overflow-y-auto px-4 py-3 sm:px-5" aria-live="polite">
        {[GREETING, ...bubbles].map((b, i) =>
          b.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[88%] whitespace-pre-wrap rounded-xl rounded-tr-sm bg-brand-700 px-3 py-2 text-sm leading-relaxed text-white">{b.text}</p>
            </div>
          ) : (
            <div key={i} className="flex">
              <div className={`max-w-[92%] rounded-xl rounded-tl-sm px-3 py-2 text-sm leading-relaxed ${b.error ? 'bg-red-50 text-red-700' : 'bg-white text-ink ring-1 ring-gray-200'}`}>
                <p className="whitespace-pre-wrap">{b.text}</p>
                {b.changes && b.changes.length > 0 && (
                  <p className="mt-1.5 text-xs font-semibold text-brand-800">Done: {b.changes.join(', ')}</p>
                )}
                {b.notice && <p className="mt-1.5 text-xs font-semibold text-amber-800">{b.notice}</p>}
              </div>
            </div>
          ),
        )}
        {busy && (
          <div className="flex" role="status" aria-label="The assistant is working">
            <span className="inline-flex gap-1 rounded-xl bg-white px-3 py-2.5 ring-1 ring-gray-200">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex items-end gap-2 border-t border-brand-200 bg-white px-3 py-3 sm:px-4">
        <label htmlFor="assistant-input" className="sr-only">
          Message to the invoice assistant
        </label>
        <textarea
          id="assistant-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          rows={2}
          placeholder="e.g. Ahmed ko 3 logo designs ka 12000 ka invoice banao"
          className="field flex-1 resize-none"
        />
        <button type="button" className="btn-primary" onClick={() => void send()} disabled={busy || !draft.trim()}>
          {busy ? 'Working…' : 'Send'}
        </button>
      </div>
    </section>
  )
}

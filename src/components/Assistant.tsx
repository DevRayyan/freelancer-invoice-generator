import { useEffect, useRef, useState } from 'react'
import { applyReply, askAssistant, type AssistantTurn } from '../lib/assistant'
import { CHAT_KEY, MAX_SAVED, parseBubbles, timeLabel, withDaySeparators, type Bubble } from '../lib/chatStore'
import { ACCENTS, colourName, fixAccent, toDateInput, type Invoice } from '../lib/invoice'
import { readStorage, writeStorage } from '../lib/storage'

interface Props {
  inv: Invoice
  update: (patch: Partial<Invoice>) => void
  aiKey: string
  model: string
  /** Saves the invoice as a PDF. Called when the person asks the assistant to download it. */
  onDownload: () => void
}

const base = import.meta.env.BASE_URL

const GREETING = 'Hi! Tell me about the job, the client and the price, and I will fill in the invoice. You can also say "clear the invoice", "new invoice" or "download it as PDF".'

function Avatar() {
  return <img src={`${base}brand/invoice-icon.svg`} alt="" className="h-8 w-8 shrink-0 rounded-lg" />
}

function Typing() {
  return (
    <div className="flex items-end gap-2" role="status" aria-label="The assistant is working">
      <Avatar />
      <span className="inline-flex gap-1 rounded-2xl rounded-bl-md bg-gray-100 px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </span>
    </div>
  )
}

/** The default colours, plus a picker for any other colour. */
function Palette({ current, onPick }: { current: string; onPick: (hex: string) => void }) {
  const [custom, setCustom] = useState(current)
  return (
    <div>
      <p className="text-sm">Pick a colour for the invoice</p>
      <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Invoice colour">
        {ACCENTS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={current.toLowerCase() === a.id.toLowerCase()}
            aria-label={a.name}
            title={a.name}
            onClick={() => onPick(a.id)}
            className={`h-8 w-8 rounded-full border-2 transition-transform hover:scale-110 ${current.toLowerCase() === a.id.toLowerCase() ? 'scale-110 border-ink' : 'border-white ring-1 ring-gray-300'}`}
            style={{ background: a.id }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-gray-200 pt-3">
        <label htmlFor="custom-colour" className="text-xs font-semibold text-gray-600">
          Or choose any colour
        </label>
        <input
          id="custom-colour"
          type="color"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="h-8 w-10 cursor-pointer rounded border border-gray-300 bg-white p-0.5"
        />
        <button type="button" className="btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => onPick(custom)}>
          Use this colour
        </button>
      </div>
    </div>
  )
}

export default function Assistant({ inv, update, aiKey, model, onDownload }: Props) {
  const [bubbles, setBubbles] = useState<Bubble[]>(() => parseBubbles(readStorage(CHAT_KEY)))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [bubbles.length, busy])
  // Keep the chat across reloads.
  useEffect(() => {
    writeStorage(CHAT_KEY, bubbles.length ? JSON.stringify(bubbles.slice(-MAX_SAVED)) : null)
  }, [bubbles])
  // Grow the box with the text, up to about five lines.
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [draft])

  if (!aiKey) return null

  async function send() {
    const message = draft.trim()
    if (!message || busy) return
    setDraft('')
    // What the model remembers: the plain chat text, without the "Done ..." notes and without errors.
    const history: AssistantTurn[] = bubbles.filter((b) => !b.error && !b.palette).map((b) => ({ role: b.role, content: b.text }))
    setBubbles((b) => [...b, { role: 'user', text: message, at: Date.now() }])
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    try {
      const r = await askAssistant(aiKey, model, history, message, inv, toDateInput(new Date()), ctl.signal)
      const result = applyReply(inv, r)
      if (result.next !== inv) update(result.next)
      const now = Date.now()
      setBubbles((b) => [
        ...b,
        { role: 'assistant', text: r.reply, at: now, changes: result.changes, notice: result.notice },
        ...(result.showColors ? [{ role: 'assistant' as const, text: 'Pick a colour for the invoice', at: now, palette: true }] : []),
      ])
      // Wait a moment so the preview shows the new values before the print dialog reads the page.
      if (result.download) setTimeout(onDownload, 400)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setBubbles((b) => [...b, { role: 'assistant', text: err instanceof Error ? err.message : 'Something went wrong. Try again.', at: Date.now(), error: true }])
      }
    } finally {
      if (abort.current === ctl) setBusy(false)
    }
  }

  /** Called when a swatch or the custom colour is chosen in the chat. No AI call is needed for this. */
  function chooseColor(hex: string) {
    const fixed = fixAccent(hex)
    update({ accent: fixed })
    setBubbles((b) => [
      ...b,
      { role: 'assistant', text: `Done, I set the invoice colour to ${colourName(fixed)}. Do you want me to download the PDF now?`, at: Date.now(), changes: ['colour'] },
    ])
  }

  function newChat() {
    abort.current?.abort()
    setBubbles([])
    setBusy(false)
    setDraft('')
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const rows = withDaySeparators(bubbles)
  const canSend = Boolean(draft.trim()) && !busy

  return (
    <section className="card overflow-hidden" aria-label="Chat to fill your invoice">
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 sm:px-5">
        <h2 className="text-base font-bold tracking-tight">Chat to fill your invoice</h2>
        <button type="button" className="btn-ghost !gap-1.5 !px-3 !py-1.5 !text-xs" onClick={newChat} disabled={bubbles.length === 0 && !busy}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          New chat
        </button>
      </div>

      <div className="max-h-[22rem] min-h-[12rem] space-y-3 overflow-y-auto px-4 py-4 sm:px-5" role="log" aria-live="polite">
        <div className="flex items-start gap-2">
          <Avatar />
          <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-gray-100 px-3.5 py-2.5 text-sm leading-relaxed">{GREETING}</p>
        </div>

        {rows.map((row) => {
          if (row.kind === 'day') {
            return (
              <div key={row.key} className="flex items-center gap-3 py-1" role="separator" aria-label={row.label}>
                <span className="h-px flex-1 bg-gray-200" />
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500">{row.label}</span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>
            )
          }
          const b = row.bubble!
          if (b.role === 'user') {
            return (
              <div key={row.key} className="flex flex-col items-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand-700 px-3.5 py-2.5 text-sm leading-relaxed text-white">{b.text}</p>
                {b.at && <time className="mt-1 px-1 text-[11px] text-gray-400">{timeLabel(b.at)}</time>}
              </div>
            )
          }
          if (b.palette) {
            return (
              <div key={row.key} className="flex items-start gap-2">
                <Avatar />
                <div className="min-w-0 max-w-[92%]">
                  <div className="rounded-2xl rounded-bl-md bg-gray-100 px-3.5 py-3">
                    <Palette current={inv.accent} onPick={chooseColor} />
                  </div>
                  {b.at && <time className="mt-1 block px-1 text-[11px] text-gray-400">{timeLabel(b.at)}</time>}
                </div>
              </div>
            )
          }
          return (
            <div key={row.key} className="flex items-start gap-2">
              <Avatar />
              <div className="min-w-0 max-w-[85%]">
                <div className={`rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm leading-relaxed ${b.error ? 'bg-red-50 text-red-700' : 'bg-gray-100'}`}>
                  <p className="whitespace-pre-wrap">{b.text}</p>
                  {b.changes && b.changes.length > 0 && <p className="mt-1.5 text-xs font-semibold text-brand-800">Done: {b.changes.join(', ')}</p>}
                  {b.notice && <p className="mt-1.5 text-xs font-semibold text-amber-800">{b.notice}</p>}
                </div>
                {b.at && <time className="mt-1 block px-1 text-[11px] text-gray-400">{timeLabel(b.at)}</time>}
              </div>
            </div>
          )
        })}

        {busy && <Typing />}
        <div ref={endRef} />
      </div>

      <div className="border-t border-gray-200 px-3 py-3 sm:px-4">
        <div className="flex items-end gap-2 rounded-2xl border border-gray-300 bg-white py-1.5 pl-4 pr-1.5 transition-colors focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600/20">
          <label htmlFor="assistant-input" className="sr-only">
            Message to the invoice assistant
          </label>
          <textarea
            id="assistant-input"
            ref={boxRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            placeholder="e.g. Ahmed ko 3 logo designs ka 12000 ka invoice banao"
            className="max-h-[120px] min-h-[36px] flex-1 resize-none self-center bg-transparent py-1.5 text-sm leading-snug text-ink placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={!canSend}
            aria-label="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-gray-400">Enter to send · Shift+Enter for a new line</p>
      </div>
    </section>
  )
}

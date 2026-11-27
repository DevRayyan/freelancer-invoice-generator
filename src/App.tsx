import { useCallback, useEffect, useRef, useState } from 'react'
import Editor from './components/Editor'
import Header from './components/Header'
import Preview from './components/Preview'
import { DEFAULT_MODEL } from './lib/groq'
import { calculate, money, nextInvoice, parseDraft, sampleInvoice, type Invoice } from './lib/invoice'
import { downloadInvoicePdf, findUnsupported, pdfFileName } from './lib/pdf'
import { readStorage, writeStorage } from './lib/storage'

const API_KEY = (import.meta.env.VITE_GROQ_API_KEY as string | undefined)?.trim() ?? ''
const MODEL = (import.meta.env.VITE_GROQ_MODEL as string | undefined)?.trim() || DEFAULT_MODEL
const DRAFT_KEY = 'fig-draft'

export default function App() {
  const [inv, setInv] = useState<Invoice>(() => (window.location.hash === '#sample' ? sampleInvoice() : parseDraft(readStorage(DRAFT_KEY))))
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [confirmNew, setConfirmNew] = useState(false)

  // Save the draft shortly after you stop typing.
  useEffect(() => {
    const t = setTimeout(() => writeStorage(DRAFT_KEY, JSON.stringify(inv)), 400)
    return () => clearTimeout(t)
  }, [inv])

  const update = useCallback(
    (patch: Partial<Invoice> | ((prev: Invoice) => Partial<Invoice>)) =>
      setInv((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) })),
    [],
  )

  // The assistant can ask for a download a moment after an update, so read the newest invoice.
  const invRef = useRef(inv)
  invRef.current = inv

  function printPdf() {
    // The PDF file name comes from the page title.
    const original = document.title
    document.title = `Invoice ${invRef.current.number || ''}`.trim()
    const restore = () => {
      document.title = original
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfNotice, setPdfNotice] = useState('')

  /** Saves the PDF straight to the computer. The print dialog is only a fallback. */
  async function downloadPdf() {
    if (pdfBusy) return
    const current = invRef.current
    setPdfNotice('')
    const bad = findUnsupported(current)
    if (bad) {
      setPdfNotice(`The PDF cannot draw the character "${bad}" (for example Urdu script), so the print dialog opened instead. Choose "Save as PDF" there.`)
      printPdf()
      return
    }
    setPdfBusy(true)
    try {
      await downloadInvoicePdf(current)
      setPdfNotice(`Saved ${pdfFileName(current)}. Check your Downloads folder.`)
    } catch {
      setPdfNotice('Could not make the PDF directly, so the print dialog opened instead. Choose "Save as PDF" there.')
      printPdf()
    } finally {
      setPdfBusy(false)
    }
  }

  const total = money(calculate(inv).total, inv.currency)

  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <div className="no-print mb-6 max-w-2xl">
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Make an invoice in a minute.</h1>
          <p className="mt-2 text-base text-gray-600">
            Fill in the details, watch the invoice build on the right, then save it as a PDF. Free, no sign-up, and nothing leaves your browser except the optional AI help.
          </p>
        </div>

        <div className="no-print mb-4 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5 lg:hidden" role="tablist" aria-label="View">
            {(['edit', 'preview'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`rounded-md px-4 py-1.5 text-sm font-semibold ${view === v ? 'bg-brand-700 text-white' : 'text-gray-700'}`}
              >
                {v === 'edit' ? 'Edit' : 'Preview'}
              </button>
            ))}
          </div>
          <span className="ml-auto text-sm text-gray-500">
            Total <strong className="tabular-nums text-ink">{total}</strong>
          </span>
          <button type="button" className="btn-primary" onClick={() => void downloadPdf()} disabled={pdfBusy}>
            {pdfBusy ? 'Preparing…' : 'Save as PDF'}
          </button>
          <button type="button" className="btn-quiet" onClick={() => setInv(sampleInvoice())}>
            Try a sample
          </button>
          {confirmNew ? (
            <span className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white py-1 pl-3 pr-1 text-sm">
              Start the next invoice? Client and items are cleared.
              <button
                type="button"
                className="btn-primary !px-3 !py-1.5"
                onClick={() => {
                  setInv((p) => nextInvoice(p))
                  setConfirmNew(false)
                  setView('edit')
                }}
              >
                Yes
              </button>
              <button type="button" className="btn-quiet" onClick={() => setConfirmNew(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="btn-ghost" onClick={() => setConfirmNew(true)}>
              New invoice
            </button>
          )}
        </div>

        {pdfNotice && (
          <p role="status" className="no-print mb-4 flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-700">
            <span>{pdfNotice}</span>
            <button type="button" className="btn-quiet shrink-0" onClick={() => setPdfNotice('')}>
              Dismiss
            </button>
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className={`no-print ${view === 'edit' ? 'block' : 'hidden'} lg:block`}>
            <Editor inv={inv} update={update} aiKey={API_KEY} model={MODEL} onDownload={() => void downloadPdf()} />
          </div>
          <div className={`preview-pane ${view === 'preview' ? 'block' : 'hidden'} lg:block`}>
            <div className="lg:sticky lg:top-4">
              <Preview inv={inv} />
            </div>
          </div>
        </div>

        {!API_KEY && (
          <p className="no-print mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            AI help is off because no Groq key was found in this build. Everything else works. To turn it on, copy <code className="font-mono">.env.example</code> to{' '}
            <code className="font-mono">.env</code> and set <code className="font-mono">VITE_GROQ_API_KEY</code>.
          </p>
        )}
      </main>

      <footer className="no-print border-t border-gray-200 py-6 text-center text-sm text-gray-500">
        Built with React, Vite and Groq · Your invoice is saved only in this browser. If you use the AI buttons, the text on the invoice is sent to Groq.
      </footer>
    </>
  )
}


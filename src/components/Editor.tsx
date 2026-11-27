import { useRef, useState } from 'react'
import { improveDescription } from '../lib/ai'
import { ACCENTS, CURRENCIES, blankItem, calculate, fixAccent, money, type Invoice, type Party } from '../lib/invoice'
import AiWriter from './AiWriter'
import Assistant from './Assistant'
import { Card, Field, NumberInput } from './Fields'

interface Props {
  inv: Invoice
  update: (patch: Partial<Invoice> | ((prev: Invoice) => Partial<Invoice>)) => void
  aiKey: string
  model: string
  onDownload: () => void
}

function PartyFields({ party, onChange, nameLabel }: { party: Party; onChange: (p: Party) => void; nameLabel: string }) {
  const set = (k: keyof Party) => (v: string) => onChange({ ...party, [k]: v })
  return (
    <>
      <Field label={nameLabel} value={party.name} onChange={set('name')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email" type="email" value={party.email} onChange={set('email')} />
        <Field label="Phone" type="tel" value={party.phone} onChange={set('phone')} />
      </div>
      <Field label="Address" multiline rows={2} value={party.address} onChange={set('address')} />
    </>
  )
}

/** Shrinks the picked image so the draft stays small enough for localStorage. */
function readLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/.test(file.type)) return reject(new Error('Choose a PNG, JPG, WebP or SVG image.'))
    if (file.size > 3_000_000) return reject(new Error('That image is over 3 MB. Choose a smaller one.'))
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const max = 360
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image.'))
    }
    img.src = url
  })
}

export default function Editor({ inv, update, aiKey, model, onDownload }: Props) {
  const totals = calculate(inv)
  const fileRef = useRef<HTMLInputElement>(null)
  const [logoError, setLogoError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [aiError, setAiError] = useState('')
  /** A short result message shown under the item that was just improved. */
  const [aiNote, setAiNote] = useState<{ id: string; text: string } | null>(null)

  const setItem = (id: string, patch: Partial<Invoice['items'][number]>) =>
    update({ items: inv.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })

  async function improve(id: string, text: string) {
    if (!text.trim()) return
    setBusyId(id)
    setAiError('')
    setAiNote(null)
    try {
      const better = await improveDescription(aiKey, model, text)
      if (!better) throw new Error('The AI sent an empty answer. Try again.')
      if (better.trim().toLowerCase() === text.trim().toLowerCase()) {
        setAiNote({ id, text: 'This line already reads well. Add the scope or quantity (for example "5-page website, 2 revisions") to make it stronger.' })
      } else {
        // Change only this item's text, so anything typed meanwhile in other fields is kept.
        update((prev) => ({ items: prev.items.map((i) => (i.id === id ? { ...i, description: better } : i)) }))
        setAiNote({ id, text: 'Improved. You can still edit it.' })
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI could not help right now.')
    } finally {
      setBusyId('')
    }
  }

  async function pickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setLogoError('')
    try {
      update({ logo: await readLogo(file) })
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not use that image.')
    }
  }

  return (
    <div className="space-y-4">
      <Assistant inv={inv} update={update} aiKey={aiKey} model={model} onDownload={onDownload} />

      <Card title="Your details" hint="Saved in this browser, so you only type them once.">
        <PartyFields party={inv.from} onChange={(from) => update({ from })} nameLabel="Your name or business" />
        <div>
          <p className="label">Logo (optional)</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {inv.logo && <img src={inv.logo} alt="Your logo" className="h-12 max-w-[140px] rounded border border-gray-200 object-contain p-1" />}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={pickLogo} className="sr-only" tabIndex={-1} />
            <button type="button" className="btn-ghost !px-3 !py-2" onClick={() => fileRef.current?.click()}>
              {inv.logo ? 'Change logo' : 'Upload logo'}
            </button>
            {inv.logo && (
              <button type="button" className="btn-quiet" onClick={() => update({ logo: '' })}>
                Remove
              </button>
            )}
          </div>
          {logoError && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {logoError}
            </p>
          )}
        </div>
      </Card>

      <Card title="Client">
        <PartyFields party={inv.to} onChange={(to) => update({ to })} nameLabel="Client name or company" />
      </Card>

      <Card title="Invoice">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Invoice number" value={inv.number} onChange={(number) => update({ number })} />
          <div>
            <label htmlFor="currency" className="label">
              Currency
            </label>
            <select id="currency" value={inv.currency} onChange={(e) => update({ currency: e.target.value })} className="field mt-1">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <Field label="Issue date" type="date" value={inv.issueDate} onChange={(issueDate) => update({ issueDate })} />
          <Field label="Due date" type="date" value={inv.dueDate} onChange={(dueDate) => update({ dueDate })} />
        </div>
        <div>
          <p className="label">Colour</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Invoice colour">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={inv.accent.toLowerCase() === a.id.toLowerCase()}
                aria-label={a.name}
                title={a.name}
                onClick={() => update({ accent: a.id })}
                className={`h-8 w-8 rounded-full border-2 transition-transform ${inv.accent.toLowerCase() === a.id.toLowerCase() ? 'scale-110 border-ink' : 'border-white ring-1 ring-gray-300'}`}
                style={{ background: a.id }}
              />
            ))}
            <label htmlFor="accent-custom" className="ml-1 text-xs font-semibold text-gray-600">
              Custom
            </label>
            {/* Any colour is allowed. A very light one is darkened so the white table header stays readable. */}
            <input
              id="accent-custom"
              type="color"
              value={inv.accent}
              onChange={(e) => update({ accent: fixAccent(e.target.value) })}
              className="h-8 w-10 cursor-pointer rounded border border-gray-300 bg-white p-0.5"
            />
          </div>
        </div>
      </Card>

      <Card title="Items">
        <div className="space-y-3">
          {inv.items.map((item, idx) => (
            <div key={item.id} className="rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`d-${item.id}`} className="label">
                  Item {idx + 1}
                </label>
                <div className="flex items-center gap-1">
                  {aiKey && (
                    <button type="button" className="btn-quiet" disabled={!item.description.trim() || busyId === item.id} onClick={() => improve(item.id, item.description)} title="Rewrite this line professionally">
                      {busyId === item.id ? 'Improving…' : 'Improve with AI'}
                    </button>
                  )}
                  {inv.items.length > 1 && (
                    <button type="button" className="btn-quiet" onClick={() => update({ items: inv.items.filter((i) => i.id !== item.id) })} aria-label={`Remove item ${idx + 1}`}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <textarea
                id={`d-${item.id}`}
                value={item.description}
                onChange={(e) => {
                  setItem(item.id, { description: e.target.value })
                  if (aiNote?.id === item.id) setAiNote(null)
                }}
                placeholder="e.g. Logo design, 3 concepts"
                rows={2}
                className="field mt-1"
              />
              {aiNote?.id === item.id && (
                <p role="status" className="mt-1.5 text-xs text-gray-600">
                  {aiNote.text}
                </p>
              )}
              <div className="mt-2 grid grid-cols-3 gap-2">
                <NumberInput label="Qty" value={item.qty} onChange={(qty) => setItem(item.id, { qty })} placeholder="1" />
                <NumberInput label="Rate" value={item.rate} onChange={(rate) => setItem(item.id, { rate })} />
                <div>
                  <p className="label">Amount</p>
                  <p className="mt-1 flex h-[42px] items-center text-sm font-semibold tabular-nums">{money(totals.lines[idx] ?? 0, inv.currency)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        {aiError && (
          <p role="alert" className="text-xs text-red-600">
            {aiError}
          </p>
        )}
        <button type="button" className="btn-ghost" onClick={() => update({ items: [...inv.items, blankItem()] })}>
          + Add item
        </button>
      </Card>

      <Card title="Discount and tax">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="dtype" className="label">
              Discount type
            </label>
            <select id="dtype" value={inv.discountType} onChange={(e) => update({ discountType: e.target.value === 'amount' ? 'amount' : 'percent' })} className="field mt-1">
              <option value="percent">Percent (%)</option>
              <option value="amount">Flat amount</option>
            </select>
          </div>
          <NumberInput label="Discount" value={inv.discount} onChange={(discount) => update({ discount })} />
          <NumberInput label="Tax (%)" value={inv.taxRate} onChange={(taxRate) => update({ taxRate })} />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={inv.showWords} onChange={(e) => update({ showWords: e.target.checked })} className="h-4 w-4 rounded border-gray-300 accent-brand-700" />
          Show the total in words
        </label>
      </Card>

      <Card title="Payment and notes">
        <Field label="Payment details" multiline rows={3} value={inv.payment} onChange={(payment) => update({ payment })} placeholder="Bank name, account title, IBAN, or Payoneer / PayPal email" />
        <Field label="Notes" multiline rows={2} value={inv.notes} onChange={(notes) => update({ notes })} />
      </Card>

      <AiWriter inv={inv} aiKey={aiKey} model={model} />
    </div>
  )
}

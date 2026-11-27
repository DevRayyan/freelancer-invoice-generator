import { calculate, formatDate, money, type Invoice, type Party } from '../lib/invoice'
import { amountInWords } from '../lib/words'

function Block({ title, party, accent }: { title: string; party: Party; accent: string }) {
  const empty = !party.name && !party.email && !party.phone && !party.address
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
        {title}
      </p>
      {empty ? (
        <p className="mt-1 text-sm text-gray-300">—</p>
      ) : (
        <div className="mt-1 space-y-0.5 text-sm leading-snug text-gray-700">
          {party.name && <p className="font-semibold text-ink">{party.name}</p>}
          {party.address && <p className="whitespace-pre-line">{party.address}</p>}
          {party.email && <p>{party.email}</p>}
          {party.phone && <p>{party.phone}</p>}
        </div>
      )}
    </div>
  )
}

/** The invoice as it prints. Everything here is what ends up on the PDF. */
export default function Preview({ inv }: { inv: Invoice }) {
  const t = calculate(inv)
  const accent = inv.accent
  const m = (c: number) => money(c, inv.currency)

  return (
    <article id="invoice-print" className="invoice-sheet rounded-xl border border-gray-200 bg-white p-6 text-ink sm:p-9" aria-label="Invoice preview">
      <header className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          {inv.logo ? (
            <img src={inv.logo} alt="" className="mb-2 max-h-16 max-w-[180px] object-contain" />
          ) : (
            inv.from.name && <p className="text-lg font-bold tracking-tight">{inv.from.name}</p>
          )}
        </div>
        <div className="text-right">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl" style={{ color: accent }}>
            Invoice
          </h2>
          <p className="mt-1 text-sm font-semibold text-gray-700">{inv.number || '—'}</p>
        </div>
      </header>

      <div className="mt-7 grid gap-6 sm:grid-cols-3">
        <Block title="From" party={inv.from} accent={accent} />
        <Block title="Bill to" party={inv.to} accent={accent} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
            Details
          </p>
          <dl className="mt-1 space-y-0.5 text-sm text-gray-700">
            <div className="flex justify-between gap-3">
              <dt>Issued</dt>
              <dd className="font-semibold text-ink">{formatDate(inv.issueDate) || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Due</dt>
              <dd className="font-semibold text-ink">{formatDate(inv.dueDate) || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Currency</dt>
              <dd className="font-semibold text-ink">{inv.currency}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-white" style={{ background: accent }}>
              <th className="rounded-l-md px-3 py-2">Description</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Rate</th>
              <th className="rounded-r-md px-3 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((i, idx) => (
              <tr key={i.id} className="border-b border-gray-200 align-top">
                <td className="whitespace-pre-line px-3 py-2.5">{i.description || <span className="text-gray-300">Item description</span>}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{i.qty}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{m(Math.round(Math.max(0, i.rate) * 100))}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{m(t.lines[idx] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex justify-end">
        <dl className="w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-gray-600">Subtotal</dt>
            <dd className="tabular-nums">{m(t.subtotal)}</dd>
          </div>
          {t.discount > 0 && (
            <div className="flex justify-between">
              <dt className="text-gray-600">Discount{inv.discountType === 'percent' ? ` (${inv.discount}%)` : ''}</dt>
              <dd className="tabular-nums">-{m(t.discount)}</dd>
            </div>
          )}
          {inv.taxRate > 0 && (
            <div className="flex justify-between">
              <dt className="text-gray-600">Tax ({inv.taxRate}%)</dt>
              <dd className="tabular-nums">{m(t.tax)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t-2 pt-2 text-base font-bold" style={{ borderColor: accent }}>
            <dt>Total</dt>
            <dd className="tabular-nums" style={{ color: accent }}>
              {m(t.total)}
            </dd>
          </div>
        </dl>
      </div>

      {inv.showWords && t.total > 0 && <p className="mt-3 text-right text-xs italic text-gray-500">{amountInWords(t.total, inv.currency)}</p>}

      {(inv.payment.trim() || inv.notes.trim()) && (
        <div className="mt-8 grid gap-6 border-t border-gray-200 pt-5 sm:grid-cols-2">
          {inv.payment.trim() && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                Payment details
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{inv.payment}</p>
            </div>
          )}
          {inv.notes.trim() && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                Notes
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{inv.notes}</p>
            </div>
          )}
        </div>
      )}
    </article>
  )
}

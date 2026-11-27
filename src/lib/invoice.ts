export interface Party {
  name: string
  email: string
  phone: string
  address: string
}

export interface Item {
  id: string
  description: string
  qty: number
  rate: number
}

export type DiscountType = 'percent' | 'amount'

export interface Invoice {
  number: string
  issueDate: string
  dueDate: string
  currency: string
  accent: string
  logo: string
  from: Party
  to: Party
  items: Item[]
  discountType: DiscountType
  discount: number
  taxRate: number
  showWords: boolean
  payment: string
  notes: string
}

export const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'CAD', 'AUD']

export const ACCENTS = [
  { id: '#C2410C', name: 'Orange' },
  { id: '#1D4ED8', name: 'Blue' },
  { id: '#047857', name: 'Green' },
  { id: '#6D28D9', name: 'Violet' },
  { id: '#BE123C', name: 'Red' },
  { id: '#111827', name: 'Black' },
]

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())

function luminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * The invoice puts white text on the accent colour (the table header, the PDF band). A light colour
 * like yellow would make that unreadable, so it is darkened until the contrast with white is at least 4.5.
 */
export function fixAccent(hex: string): string {
  const n = parseInt(hex.trim().slice(1), 16)
  let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  for (let i = 0; i < 60 && 1.05 / (luminance(r, g, b) + 0.05) < 4.5; i++) {
    r = Math.round(r * 0.93)
    g = Math.round(g * 0.93)
    b = Math.round(b * 0.93)
  }
  const h = (v: number) => v.toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase()
}

/** "Blue" for a palette colour, otherwise the hex code. */
export function colourName(hex: string): string {
  return ACCENTS.find((a) => a.id.toLowerCase() === hex.trim().toLowerCase())?.name ?? hex.trim().toUpperCase()
}

let counter = 0
export const newId = (): string => `i${Date.now().toString(36)}${(counter++).toString(36)}`

const pad = (n: number) => String(n).padStart(2, '0')

/** Local date as YYYY-MM-DD, which is what <input type="date"> uses. */
export function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return toDateInput(new Date(y, m - 1, d + days))
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** INV-009 -> INV-010. Keeps the zero padding. Without a trailing number it appends -2. */
export function nextInvoiceNumber(current: string): string {
  const m = current.trim().match(/^(.*?)(\d+)$/)
  if (!m) return current.trim() ? `${current.trim()}-2` : 'INV-001'
  const next = String(Number(m[2]) + 1).padStart(m[2].length, '0')
  return `${m[1]}${next}`
}

export const emptyParty = (): Party => ({ name: '', email: '', phone: '', address: '' })

export function blankItem(): Item {
  return { id: newId(), description: '', qty: 1, rate: 0 }
}

export function newInvoice(today = new Date()): Invoice {
  const issue = toDateInput(today)
  return {
    number: 'INV-001',
    issueDate: issue,
    dueDate: addDays(issue, 14),
    currency: 'PKR',
    accent: ACCENTS[0].id,
    logo: '',
    from: emptyParty(),
    to: emptyParty(),
    items: [blankItem()],
    discountType: 'percent',
    discount: 0,
    taxRate: 0,
    showWords: true,
    payment: '',
    notes: 'Thank you for your business.',
  }
}

/**
 * Clears the work: client, items, discount and dates. Your own details, logo, payment info,
 * colour, currency, tax rate, notes and the invoice number stay, so you do not retype them.
 */
export function clearInvoice(prev: Invoice, today = new Date()): Invoice {
  const fresh = newInvoice(today)
  return {
    ...fresh,
    number: prev.number,
    currency: prev.currency,
    accent: prev.accent,
    logo: prev.logo,
    from: prev.from,
    taxRate: prev.taxRate,
    showWords: prev.showWords,
    payment: prev.payment,
    notes: prev.notes,
  }
}

const hasDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)

/** What an invoice still needs before it is worth sending. Used to make the assistant ask. */
export function missingFields(inv: Invoice): string[] {
  const out: string[] = []
  if (!inv.from.name.trim()) out.push('your name or business name')
  if (!inv.to.name.trim()) out.push('the client name')
  if (!hasDate(inv.issueDate)) out.push('the issue date')
  if (!hasDate(inv.dueDate)) out.push('the due date')
  inv.items.forEach((item, idx) => {
    const n = idx + 1
    if (!item.description.trim()) out.push(`the description of item ${n}`)
    else if (!(item.rate > 0)) out.push(`the price of item ${n} ("${item.description.trim()}")`)
  })
  return out
}

/** The next invoice for the same business: details stay, the client and items are cleared. */
export function nextInvoice(prev: Invoice, today = new Date()): Invoice {
  const fresh = newInvoice(today)
  return {
    ...fresh,
    number: nextInvoiceNumber(prev.number),
    currency: prev.currency,
    accent: prev.accent,
    logo: prev.logo,
    from: prev.from,
    taxRate: prev.taxRate,
    showWords: prev.showWords,
    payment: prev.payment,
    notes: prev.notes,
  }
}

/** All money is worked out in whole cents so totals never drift (0.1 + 0.2 problems). */
const cents = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 100)
const num = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

export interface Totals {
  lines: number[]
  subtotal: number
  discount: number
  taxable: number
  tax: number
  total: number
}

export function calculate(inv: Pick<Invoice, 'items' | 'discountType' | 'discount' | 'taxRate'>): Totals {
  const lines = inv.items.map((i) => Math.round(Math.max(0, num(i.qty)) * cents(Math.max(0, num(i.rate)))))
  const subtotal = lines.reduce((s, n) => s + n, 0)
  const rawDiscount =
    inv.discountType === 'percent' ? Math.round((subtotal * Math.max(0, Math.min(100, num(inv.discount)))) / 100) : cents(Math.max(0, num(inv.discount)))
  const discount = Math.min(rawDiscount, subtotal)
  const taxable = subtotal - discount
  const tax = Math.round((taxable * Math.max(0, num(inv.taxRate))) / 100)
  return { lines, subtotal, discount, taxable, tax, total: taxable + tax }
}

export function money(totalCents: number, currency: string): string {
  const value = totalCents / 100
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(value).replace(/ /g, ' ')
  } catch {
    return `${currency} ${value.toFixed(2)}`
  }
}

/** Reads a saved draft back safely. Anything missing or the wrong type falls back to a default. */
export function parseDraft(raw: string | null, today = new Date()): Invoice {
  const base = newInvoice(today)
  if (!raw) return base
  try {
    const d = JSON.parse(raw) as Partial<Invoice>
    if (!d || typeof d !== 'object') return base
    const str = (v: unknown, fb: string) => (typeof v === 'string' ? v : fb)
    const party = (p: unknown, fb: Party): Party => {
      const o = (p && typeof p === 'object' ? p : {}) as Partial<Party>
      return { name: str(o.name, fb.name), email: str(o.email, fb.email), phone: str(o.phone, fb.phone), address: str(o.address, fb.address) }
    }
    const items = Array.isArray(d.items)
      ? d.items.map((i) => ({
          id: str((i as Item)?.id, newId()),
          description: str((i as Item)?.description, ''),
          qty: num((i as Item)?.qty),
          rate: num((i as Item)?.rate),
        }))
      : base.items
    return {
      number: str(d.number, base.number),
      issueDate: str(d.issueDate, base.issueDate),
      dueDate: str(d.dueDate, base.dueDate),
      currency: CURRENCIES.includes(d.currency as string) ? (d.currency as string) : base.currency,
      accent: isHexColor(d.accent) ? fixAccent(d.accent) : base.accent,
      logo: str(d.logo, ''),
      from: party(d.from, base.from),
      to: party(d.to, base.to),
      items: items.length ? items : base.items,
      discountType: d.discountType === 'amount' ? 'amount' : 'percent',
      discount: num(d.discount),
      taxRate: num(d.taxRate),
      showWords: d.showWords !== false,
      payment: str(d.payment, ''),
      notes: str(d.notes, base.notes),
    }
  } catch {
    return base
  }
}

/** Made-up details so someone can see a finished invoice straight away. */
export function sampleInvoice(today = new Date()): Invoice {
  const inv = newInvoice(today)
  return {
    ...inv,
    number: 'INV-014',
    currency: 'PKR',
    from: { name: 'Sara Khan Studio', email: 'sara@example.com', phone: '+92 300 1234567', address: '12 Garden Town\nLahore, Pakistan' },
    to: { name: 'Brightloop Agency', email: 'accounts@brightloop.example', phone: '', address: '45 Blue Area\nIslamabad, Pakistan' },
    items: [
      { id: newId(), description: 'Landing page design, 3 concepts', qty: 1, rate: 45000 },
      { id: newId(), description: 'Revisions and handover files', qty: 2, rate: 7500 },
      { id: newId(), description: 'Icon set (24 icons)', qty: 24, rate: 500 },
    ],
    discountType: 'percent',
    discount: 5,
    taxRate: 0,
    payment: 'Bank: Example Bank\nAccount title: Sara Khan\nIBAN: PK00 EXAM 0000 0000 0000 0000',
    notes: 'Payment due within 14 days. Thank you for your business.',
  }
}

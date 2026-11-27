import { GroqError, chat, type ChatMessage } from './groq'
import { CURRENCIES, calculate, clearInvoice, fixAccent, isHexColor, missingFields, newId, nextInvoice, type Invoice, type Item, type Party } from './invoice'

export type Action = 'clear' | 'new_invoice' | 'download' | 'show_colors'
const ACTIONS: Action[] = ['clear', 'new_invoice', 'download', 'show_colors']

export interface AssistantTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface Reply {
  reply: string
  /** Raw, untrusted. Always run it through applyUpdates before using it. */
  updates: unknown
  /** Only known action names get through. */
  actions: Action[]
}

export interface Applied {
  patch: Partial<Invoice>
  /** Short names of what changed, for the chat bubble: "client", "2 items", "tax". */
  changes: string[]
}

/** How many earlier messages go to the model with each new one: the last 12 exchanges. */
const MAX_TURNS = 24

export function systemPrompt(today: string): string {
  return `You are the assistant inside an invoice maker for freelancers. The person describes a job in their own words, in English or Roman Urdu, and you fill in the invoice for them.
Today's date is ${today}.

Answer with ONE JSON object, no prose, in exactly this shape:
{
  "reply": string,    // 1-2 short sentences. Say what you did, or ask ONE question if something important is missing
  "actions": [ "clear" | "new_invoice" | "download" | "show_colors" ],   // usually []. See the action rules below
  "updates": {        // include ONLY the fields that change. Use {} if nothing changes
    "from": { "name": string, "email": string, "phone": string, "address": string },
    "to":   { "name": string, "email": string, "phone": string, "address": string },
    "number": string,
    "issueDate": "YYYY-MM-DD",
    "dueDate": "YYYY-MM-DD",
    "currency": "PKR" | "USD" | "EUR" | "GBP" | "AED" | "SAR" | "INR" | "CAD" | "AUD",
    "accent": "#RRGGBB",   // the invoice colour
    "items": [ { "description": string, "qty": number, "rate": number } ],
    "discount": { "type": "percent" | "amount", "value": number },
    "taxRate": number,
    "payment": string,
    "notes": string
  }
}

Rules:
- You are given the CURRENT INVOICE as JSON. Change only what the person asked for. In "from" and "to" send only the fields that change.
- When items change, send the COMPLETE list of items, with the existing ones kept unless the person asked to remove them. "rate" is the price of one unit and "qty" is how many units.
- "description" is a short professional line, like "Website development" or "Logo design, 3 concepts".
- Work out dates from today's date. "Due in 10 days" means ${today} plus 10 days. If the issue date is not mentioned, leave it alone.
- Never invent amounts, names, emails, phone numbers, addresses or bank details. If a price is missing, add the item with rate 0 and ask for it in "reply".
- Numbers are plain numbers. Turn "50,000" into 50000, "1k" into 1000, "2.5k" into 2500, "1 lakh" into 100000 and "1 crore" into 10000000.
- Currency: "$" or "dollars" means USD, "£" means GBP, "€" means EUR, "Rs", "rupees" or "PKR" means PKR, "AED" or "dirham" means AED, "SAR" or "riyal" means SAR, "₹" means INR. When the person gives an amount in a currency that is not the invoice's current currency, set "currency" in "updates" to it. Do not ask them to confirm it.
- Actions. Use "clear" when the person asks to clear, reset, empty or start over (this clears the client, items and dates and keeps their own details). Use "new_invoice" when they ask for a new or next invoice (this also counts the invoice number up). Use "download" when they ask to download, save, print or export the PDF. The app does the action. For "download", the PDF is saved straight to the person's computer, so say that, for example "Downloading your PDF." Never mention a link or a file name.
- Colour. When the person wants to change the invoice colour but does not say which one ("change the colour", "colour change karo"), use the "show_colors" action and say in "reply" to pick one of the colours shown below. The app shows the palette. When they name a colour, set "accent" in "updates": Orange #C2410C, Blue #1D4ED8, Green #047857, Violet #6D28D9, Red #BE123C, Black #111827. For any other colour name pick a deep hex of that colour. After you change the colour, end "reply" by asking if they want to download the PDF now.
- When the person says yes (yes, ok, haan, kardo, theek hai) to your question about downloading the PDF, use the "download" action.
- Never say you did something that is not in "updates" or "actions". Do not say "cleared" unless "actions" has "clear".
- You are also given MISSING, a list the app worked out of what the invoice still needs. If it is not empty, and the person asked to download, do NOT use the "download" action. Instead ask ONE short question about the most important missing thing, and offer a sensible default when there is one. For the issue date, offer today's date, for example "Should I put today's date, ${today}, as the issue date?". For a missing due date, offer 14 days after the issue date.
- When the person answers yes, ok or haan to a question you asked, apply what you offered in "updates".
- After you fill in details, if MISSING still has something important, add ONE short question about it to "reply".
- If the person names a different client than the one on the current invoice, this is a new invoice for that client. Replace the items with the new ones, keep the tax, currency and the sender's details as they are unless told otherwise, and say in "reply" that you started a new set of items.
- Match the language of the LAST message. An English message gets an English reply. A message written in Roman Urdu gets a Roman Urdu reply. Never switch language on your own.
- You only help with this invoice. If the message is about something else, put {} in "updates" and say in "reply" that you can only help with the invoice.`
}

/** The invoice as the assistant sees it. The logo image is left out, it is large and not useful. */
export function snapshot(inv: Invoice): Record<string, unknown> {
  return {
    number: inv.number,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    from: inv.from,
    to: inv.to,
    items: inv.items.map((i) => ({ description: i.description, qty: i.qty, rate: i.rate })),
    discount: { type: inv.discountType, value: inv.discount },
    taxRate: inv.taxRate,
    payment: inv.payment,
    notes: inv.notes,
  }
}

function extractJson(raw: string): unknown {
  const text = raw.trim()
  try {
    return JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1))
    throw new Error('The assistant did not answer in the right format. Try again.')
  }
}

export function parseReply(raw: string): Reply {
  const data = extractJson(raw) as Record<string, unknown>
  const reply = typeof data?.reply === 'string' ? data.reply.trim() : ''
  const actions = Array.isArray(data?.actions) ? ACTIONS.filter((a) => (data.actions as unknown[]).includes(a)) : []
  return { reply: reply || 'Done.', updates: data?.updates, actions }
}

export async function askAssistant(
  key: string,
  model: string,
  history: AssistantTurn[],
  message: string,
  inv: Invoice,
  today: string,
  signal?: AbortSignal,
): Promise<Reply> {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(today) },
    ...history.slice(-MAX_TURNS).map((t): ChatMessage => ({ role: t.role, content: t.content })),
    {
      role: 'user',
      content: `CURRENT INVOICE:\n${JSON.stringify(snapshot(inv))}\n\nMISSING (checked by the app): ${missingFields(inv).join('; ') || 'nothing'}\n\nPERSON SAYS:\n${message}`,
    },
  ]
  let raw: string
  try {
    raw = await chat(key, { model, messages, json: true, temperature: 0.1, signal })
  } catch (err) {
    // Groq sometimes fails to produce JSON in JSON mode (400 "failed_generation"). Ask once more
    // without JSON mode. The prompt still asks for JSON and parseReply finds it in the text.
    if (err instanceof GroqError && err.status === 400) raw = await chat(key, { model, messages, json: false, temperature: 0.1, signal })
    else throw err
  }
  return parseReply(raw)
}

// ---- Applying the answer. Nothing from the model is trusted, so every field is checked. ----

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function text(v: unknown, max: number): string | undefined {
  return typeof v === 'string' ? v.trim().slice(0, max) : undefined
}

/** Accepts 50000, "50000" and "50,000". Rejects anything that is not a plain non-negative number. */
export function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : undefined
  if (typeof v === 'string') {
    const cleaned = v.replace(/,/g, '').trim()
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined
    return Number(cleaned)
  }
  return undefined
}

export function validDate(v: unknown): string | undefined {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined
  const [y, m, d] = v.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? v : undefined
}

function mergeParty(current: Party, raw: unknown): Party | undefined {
  if (!isObject(raw)) return undefined
  const next = { ...current }
  let changed = false
  for (const [key, max] of [['name', 120], ['email', 120], ['phone', 40], ['address', 300]] as const) {
    const v = text(raw[key], max)
    if (v !== undefined && v !== current[key]) {
      next[key] = v
      changed = true
    }
  }
  return changed ? next : undefined
}

export function applyUpdates(inv: Invoice, raw: unknown): Applied {
  const patch: Partial<Invoice> = {}
  const changes: string[] = []
  if (!isObject(raw)) return { patch, changes }

  const from = mergeParty(inv.from, raw.from)
  if (from) {
    patch.from = from
    changes.push('your details')
  }
  const to = mergeParty(inv.to, raw.to)
  if (to) {
    patch.to = to
    changes.push('client')
  }

  const number = text(raw.number, 40)
  if (number && number !== inv.number) {
    patch.number = number
    changes.push('invoice number')
  }

  const issue = validDate(raw.issueDate)
  const due = validDate(raw.dueDate)
  if (issue && issue !== inv.issueDate) patch.issueDate = issue
  if (due && due !== inv.dueDate) patch.dueDate = due
  if (patch.issueDate || patch.dueDate) changes.push('dates')

  const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : ''
  if (CURRENCIES.includes(currency) && currency !== inv.currency) {
    patch.currency = currency
    changes.push('currency')
  }

  if (isHexColor(raw.accent)) {
    const accent = fixAccent(raw.accent)
    if (accent.toLowerCase() !== inv.accent.toLowerCase()) {
      patch.accent = accent
      changes.push('colour')
    }
  }

  if (Array.isArray(raw.items)) {
    const items: Item[] = raw.items
      .filter(isObject)
      .slice(0, 50)
      .map((row, idx) => ({
        // Keep the id of the item in the same position, so the form does not lose focus or state.
        id: inv.items[idx]?.id ?? newId(),
        description: text(row.description, 300) ?? '',
        qty: toNumber(row.qty) ?? 1,
        rate: toNumber(row.rate) ?? 0,
      }))
      .filter((i) => i.description || i.rate > 0)
    const same = JSON.stringify(items.map(({ description, qty, rate }) => [description, qty, rate])) ===
      JSON.stringify(inv.items.map(({ description, qty, rate }) => [description, qty, rate]))
    if (items.length && !same) {
      patch.items = items
      changes.push(items.length === 1 ? '1 item' : `${items.length} items`)
    }
  }

  if (isObject(raw.discount)) {
    const type = raw.discount.type === 'amount' ? 'amount' : raw.discount.type === 'percent' ? 'percent' : undefined
    const value = toNumber(raw.discount.value)
    if (type && value !== undefined) {
      const v = type === 'percent' ? Math.min(100, value) : value
      if (type !== inv.discountType || v !== inv.discount) {
        patch.discountType = type
        patch.discount = v
        changes.push('discount')
      }
    }
  }

  const tax = toNumber(raw.taxRate)
  if (tax !== undefined && Math.min(100, tax) !== inv.taxRate) {
    patch.taxRate = Math.min(100, tax)
    changes.push('tax')
  }

  const payment = text(raw.payment, 600)
  if (payment !== undefined && payment !== inv.payment) {
    patch.payment = payment
    changes.push('payment details')
  }
  const notes = text(raw.notes, 600)
  if (notes !== undefined && notes !== inv.notes) {
    patch.notes = notes
    changes.push('notes')
  }

  return { patch, changes }
}

export interface ReplyResult {
  /** The invoice after the actions and updates. Equal to the old one if nothing changed. */
  next: Invoice
  /** For the chat bubble, for example ["cleared the invoice", "client", "1 item"]. */
  changes: string[]
  /** True when the PDF should be saved now. */
  download: boolean
  /** True when the chat should show the colour palette. */
  showColors: boolean
  /** Why a requested action was not done, if it was not. */
  notice?: string
}

/**
 * Applies a whole assistant answer. A reset action goes first, then the field updates on top of it,
 * so "start over, invoice Ali for logo design" works in one message.
 */
export function applyReply(inv: Invoice, reply: Reply, today = new Date()): ReplyResult {
  let base = inv
  const changes: string[] = []

  if (reply.actions.includes('new_invoice')) {
    base = nextInvoice(inv, today)
    changes.push(`started invoice ${base.number}`)
  } else if (reply.actions.includes('clear')) {
    base = clearInvoice(inv, today)
    changes.push('cleared the client and items')
  }

  const applied = applyUpdates(base, reply.updates)
  const next = Object.keys(applied.patch).length ? { ...base, ...applied.patch } : base
  changes.push(...applied.changes)

  let download = false
  let notice: string | undefined
  if (reply.actions.includes('download')) {
    const missing = missingFields(next)
    if (calculate(next).total <= 0) {
      notice = 'Not saved yet: the invoice total is 0. Add an item with a price first.'
    } else if (missing.length) {
      notice = `Not saved yet: still missing ${missing[0]}.`
    } else {
      download = true
      changes.push('downloading the PDF')
    }
  }

  return { next, changes, download, notice, showColors: reply.actions.includes('show_colors') }
}

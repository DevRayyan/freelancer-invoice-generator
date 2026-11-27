import { chat } from './groq'
import { calculate, formatDate, money, type Invoice } from './invoice'

const clean = (s: string) => s.trim().replace(/^["'`]+|["'`]+$/g, '').trim()

/** Rewrites one line-item description so it reads like a professional invoice line. */
export async function improveDescription(key: string, model: string, text: string, signal?: AbortSignal): Promise<string> {
  const out = await chat(key, {
    model,
    signal,
    temperature: 0.3,
    messages: [
      {
        role: 'system',
        content:
          `You polish line items for freelancer invoices. Rewrite the text as one clear, professional line, under 14 words.
- Fix spelling and spacing, and use the standard industry term ("website" not "web site", "logo design", "copywriting", "mobile app development").
- Name the deliverable plainly and use sentence case.
- Keep every fact the user gave. Never add numbers, quantities, tools, deliverables or dates they did not mention.
- If the text is already good, keep the meaning and only tighten the wording.
Answer with the line only, no quotes, no full stop at the end.`,
      },
      { role: 'user', content: text },
    ],
  })
  return clean(out)
}

export type MessageKind = 'send' | 'reminder' | 'thanks'

const KIND_RULE: Record<MessageKind, string> = {
  send: 'Write the email that sends this invoice to the client. Say the invoice is attached, the amount and the due date, and how to pay.',
  reminder: 'Write a polite payment reminder. Mention the invoice number, the amount and the due date. Friendly, firm, no guilt-tripping, and ask them to reply if there is a problem.',
  thanks: 'Write a short thank-you note after the payment was received. Confirm the invoice number and amount.',
}

export function messageFacts(inv: Invoice): string {
  const t = calculate(inv)
  return [
    `Invoice number: ${inv.number || 'n/a'}`,
    `Total: ${money(t.total, inv.currency)}`,
    `Issue date: ${formatDate(inv.issueDate) || 'n/a'}`,
    `Due date: ${formatDate(inv.dueDate) || 'n/a'}`,
    `From (me): ${inv.from.name || 'n/a'}`,
    `To (client): ${inv.to.name || 'n/a'}`,
    `Work: ${inv.items.map((i) => i.description.trim()).filter(Boolean).join('; ') || 'n/a'}`,
    inv.payment.trim() ? `Payment details: ${inv.payment.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Drafts the email text. It may only use the facts it is given. */
export async function draftMessage(key: string, model: string, kind: MessageKind, inv: Invoice, signal?: AbortSignal): Promise<string> {
  return chat(key, {
    model,
    signal,
    temperature: 0.5,
    messages: [
      {
        role: 'system',
        content: `You write short, clear business emails for a freelancer. ${KIND_RULE[kind]}
Rules:
- Use only the facts given. If a fact says n/a, leave it out. Never invent amounts, dates, bank details or names.
- Start with a "Subject:" line, then a blank line, then the body. Under 120 words. Plain text, no markdown.
- Sign off with the sender's name if it is known.`,
      },
      { role: 'user', content: messageFacts(inv) },
    ],
  })
}

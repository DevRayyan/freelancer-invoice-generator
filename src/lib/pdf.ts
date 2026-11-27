import { calculate, formatDate, money, type Invoice, type Party } from './invoice'
import { amountInWords } from './words'

/**
 * The PDF fonts only hold these characters (see scripts/make-pdf-fonts.mjs): basic Latin,
 * Latin-1 letters and a few punctuation and currency marks. Anything else, for example Urdu
 * script, cannot be drawn, so the caller falls back to the browser's print dialog.
 */
const EXTRA = '–—‘’“”•…€₹×'

export function isSupportedChar(ch: string): boolean {
  const code = ch.charCodeAt(0)
  return (code >= 32 && code <= 126) || (code >= 160 && code <= 255) || EXTRA.includes(ch) || ch === '\n' || ch === '\r' || ch === '\t'
}

/** Returns the first character the PDF font cannot draw, or '' if every character is fine. */
export function findUnsupported(inv: Invoice): string {
  const parts: string[] = [
    inv.number,
    inv.currency,
    inv.payment,
    inv.notes,
    ...Object.values(inv.from),
    ...Object.values(inv.to),
    ...inv.items.map((i) => i.description),
  ]
  for (const part of parts) {
    for (const ch of part) if (!isSupportedChar(ch)) return ch
  }
  return ''
}

/** "Invoice INV-003.pdf", with characters that file systems reject replaced. */
export function pdfFileName(inv: Pick<Invoice, 'number'>): string {
  const clean = inv.number.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim()
  return `Invoice ${clean || 'draft'}.pdf`
}

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const INK: [number, number, number] = [17, 24, 39]
const TEXT: [number, number, number] = [55, 65, 81]
const MUTED: [number, number, number] = [107, 114, 128]
const LINE: [number, number, number] = [229, 231, 235]

const PAGE_W = 210
const PAGE_H = 297
const M = 16
const BOTTOM = PAGE_H - 16

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve(null)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Draws the invoice and returns the jsPDF document. jsPDF and the fonts load only when this runs. */
export async function buildInvoicePdf(inv: Invoice) {
  const [{ jsPDF }, fonts] = await Promise.all([import('jspdf'), import('./pdfFonts')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.addFileToVFS('GoogleSans-Regular.ttf', fonts.GOOGLE_SANS_REGULAR)
  doc.addFont('GoogleSans-Regular.ttf', 'GoogleSans', 'normal')
  doc.addFileToVFS('GoogleSans-Bold.ttf', fonts.GOOGLE_SANS_BOLD)
  doc.addFont('GoogleSans-Bold.ttf', 'GoogleSans', 'bold')
  doc.setProperties({ title: `Invoice ${inv.number}`, author: inv.from.name || undefined, creator: 'Freelancer Invoice' })

  const accent = hexToRgb(inv.accent)
  const t = calculate(inv)
  const m = (c: number) => money(c, inv.currency)

  const font = (weight: 'normal' | 'bold', size: number, color: [number, number, number] = TEXT) => {
    doc.setFont('GoogleSans', weight)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }
  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text, width) as string[]

  let y = 18

  // ---- Header: logo or business name on the left, "Invoice" and the number on the right ----
  let headerBottom = y + 12
  const logo = inv.logo ? await loadImage(inv.logo) : null
  if (logo && logo.width > 0) {
    const scale = Math.min(52 / logo.width, 18 / logo.height)
    const w = logo.width * scale
    const h = logo.height * scale
    doc.addImage(inv.logo, inv.logo.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG', M, y, w, h)
    headerBottom = Math.max(headerBottom, y + h)
  } else if (inv.from.name.trim()) {
    font('bold', 14, INK)
    doc.text(wrap(inv.from.name.trim(), 90), M, y + 6)
  }
  font('bold', 26, accent)
  doc.text('Invoice', PAGE_W - M, y + 7, { align: 'right' })
  font('bold', 10, MUTED)
  doc.text(inv.number || '-', PAGE_W - M, y + 14, { align: 'right' })
  y = headerBottom + 10

  // ---- From, Bill to, Details ----
  const colW = 54
  const cols = [M, M + 62, M + 124]
  const heading = (label: string, x: number) => {
    font('bold', 7.5, accent)
    doc.text(label, x, y)
  }
  const party = (p: Party, x: number): number => {
    let yy = y + 5.5
    if (p.name.trim()) {
      font('bold', 9.5, INK)
      for (const line of wrap(p.name.trim(), colW)) {
        doc.text(line, x, yy)
        yy += 4.6
      }
    }
    font('normal', 9, TEXT)
    for (const value of [p.address, p.email, p.phone]) {
      if (!value.trim()) continue
      for (const line of wrap(value.trim(), colW)) {
        doc.text(line, x, yy)
        yy += 4.3
      }
    }
    if (yy === y + 5.5) {
      font('normal', 9, LINE)
      doc.text('-', x, yy)
      yy += 4.3
    }
    return yy
  }
  heading('FROM', cols[0])
  heading('BILL TO', cols[1])
  heading('DETAILS', cols[2])
  const b1 = party(inv.from, cols[0])
  const b2 = party(inv.to, cols[1])
  let detailY = y + 5.5
  for (const [label, value] of [
    ['Issued', formatDate(inv.issueDate) || '-'],
    ['Due', formatDate(inv.dueDate) || '-'],
    ['Currency', inv.currency],
  ] as const) {
    font('normal', 9, TEXT)
    doc.text(label, cols[2], detailY)
    font('bold', 9, INK)
    doc.text(value, cols[2] + colW, detailY, { align: 'right' })
    detailY += 4.6
  }
  y = Math.max(b1, b2, detailY) + 8

  // ---- Items table ----
  const xDesc = M + 3
  const descW = 84
  const xQty = M + 104
  const xRate = M + 138
  const xAmt = PAGE_W - M - 3

  const tableHeader = () => {
    doc.setFillColor(...accent)
    doc.roundedRect(M, y, PAGE_W - 2 * M, 8, 1.2, 1.2, 'F')
    font('bold', 7.5, [255, 255, 255])
    doc.text('DESCRIPTION', xDesc, y + 5.3)
    doc.text('QTY', xQty, y + 5.3, { align: 'right' })
    doc.text('RATE', xRate, y + 5.3, { align: 'right' })
    doc.text('AMOUNT', xAmt, y + 5.3, { align: 'right' })
    y += 8
  }
  tableHeader()

  inv.items.forEach((item, idx) => {
    const lines = wrap(item.description.trim() || ' ', descW)
    const rowH = Math.max(lines.length, 1) * 4.6 + 5.5
    if (y + rowH > BOTTOM) {
      doc.addPage()
      y = M
      tableHeader()
    }
    font('normal', 9.5, INK)
    doc.text(lines, xDesc, y + 6)
    font('normal', 9.5, TEXT)
    doc.text(String(item.qty), xQty, y + 6, { align: 'right' })
    doc.text(m(Math.round(Math.max(0, item.rate) * 100)), xRate, y + 6, { align: 'right' })
    font('bold', 9.5, INK)
    doc.text(m(t.lines[idx] ?? 0), xAmt, y + 6, { align: 'right' })
    y += rowH
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, y, PAGE_W - M, y)
  })

  // ---- Totals ----
  const rows: [string, string][] = [['Subtotal', m(t.subtotal)]]
  if (t.discount > 0) rows.push([`Discount${inv.discountType === 'percent' ? ` (${inv.discount}%)` : ''}`, `-${m(t.discount)}`])
  if (inv.taxRate > 0) rows.push([`Tax (${inv.taxRate}%)`, m(t.tax)])
  const words = inv.showWords && t.total > 0 ? wrap(amountInWords(t.total, inv.currency), 100) : []
  const totalsH = rows.length * 6 + 14 + (words.length ? words.length * 4 + 3 : 0)
  if (y + 8 + totalsH > BOTTOM) {
    doc.addPage()
    y = M
  }
  y += 8
  const tx = PAGE_W - M - 72
  for (const [label, value] of rows) {
    font('normal', 9.5, MUTED)
    doc.text(label, tx, y)
    font('normal', 9.5, INK)
    doc.text(value, PAGE_W - M, y, { align: 'right' })
    y += 6
  }
  doc.setDrawColor(...accent)
  doc.setLineWidth(0.6)
  doc.line(tx, y - 2.5, PAGE_W - M, y - 2.5)
  y += 3.5
  font('bold', 11.5, INK)
  doc.text('Total', tx, y)
  font('bold', 11.5, accent)
  doc.text(m(t.total), PAGE_W - M, y, { align: 'right' })
  y += 6
  if (words.length) {
    font('normal', 8, MUTED)
    doc.text(words, PAGE_W - M, y, { align: 'right' })
    y += words.length * 4
  }

  // ---- Payment details and notes ----
  const payment = inv.payment.trim()
  const notes = inv.notes.trim()
  if (payment || notes) {
    const boxW = 84
    const payLines = payment ? wrap(payment, boxW) : []
    const noteLines = notes ? wrap(notes, boxW) : []
    const need = 12 + Math.max(payLines.length, noteLines.length) * 4.4
    if (y + 10 + need > BOTTOM) {
      doc.addPage()
      y = M
    }
    y += 10
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, y, PAGE_W - M, y)
    y += 7
    const block = (label: string, lines: string[], x: number) => {
      if (!lines.length) return
      font('bold', 7.5, accent)
      doc.text(label, x, y)
      font('normal', 9, TEXT)
      doc.text(lines, x, y + 5.2)
    }
    block('PAYMENT DETAILS', payLines, M)
    block('NOTES', noteLines, M + 94)
  }

  return doc
}

/** Builds the PDF and saves it straight to the computer. */
export async function downloadInvoicePdf(inv: Invoice): Promise<void> {
  const doc = await buildInvoicePdf(inv)
  doc.save(pdfFileName(inv))
}

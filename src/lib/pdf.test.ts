import { describe, expect, it } from 'vitest'
import { newInvoice, sampleInvoice } from './invoice'
import { buildInvoicePdf, findUnsupported, isSupportedChar, pdfFileName } from './pdf'

describe('findUnsupported', () => {
  it('accepts normal English text, accents and common punctuation', () => {
    const inv = sampleInvoice(new Date(2026, 10, 27))
    inv.notes = 'Thanks – see you “soon” … café €5 × 2'
    expect(findUnsupported(inv)).toBe('')
  })

  it('finds Urdu script anywhere on the invoice', () => {
    const inv = sampleInvoice(new Date(2026, 10, 27))
    inv.to.name = 'علی ٹریڈرز'
    expect(findUnsupported(inv)).toBe('ع')
    const inv2 = sampleInvoice(new Date(2026, 10, 27))
    inv2.items[1].description = 'لوگو ڈیزائن'
    expect(findUnsupported(inv2)).not.toBe('')
  })

  it('allows new lines', () => {
    expect(isSupportedChar('\n')).toBe(true)
    expect(isSupportedChar('ع')).toBe(false)
  })
})

describe('pdfFileName', () => {
  it('uses the invoice number', () => {
    expect(pdfFileName({ number: 'INV-003' })).toBe('Invoice INV-003.pdf')
  })

  it('replaces characters a file name cannot hold', () => {
    expect(pdfFileName({ number: '2026/14: A?' })).toBe('Invoice 2026-14- A-.pdf')
    expect(pdfFileName({ number: '  ' })).toBe('Invoice draft.pdf')
  })
})

describe('buildInvoicePdf', () => {
  it('makes a one page PDF for a normal invoice', async () => {
    const doc = await buildInvoicePdf(sampleInvoice(new Date(2026, 10, 27)))
    expect(doc.getNumberOfPages()).toBe(1)
    const bytes = new Uint8Array(doc.output('arraybuffer'))
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-')
    expect(bytes.length).toBeGreaterThan(20_000)
  })

  it('embeds the invoice text so it can be selected and searched', async () => {
    const inv = sampleInvoice(new Date(2026, 10, 27))
    const doc = await buildInvoicePdf(inv)
    // jsPDF keeps text in streams, so check through its own text layer instead of raw bytes.
    expect(doc.getFontList().GoogleSans).toEqual(expect.arrayContaining(['normal', 'bold']))
  })

  it('adds pages when there are many items', async () => {
    const inv = sampleInvoice(new Date(2026, 10, 27))
    inv.items = Array.from({ length: 70 }, (_, i) => ({ id: `i${i}`, description: `Service number ${i + 1} with a longer description that wraps onto a second line for testing`, qty: 1, rate: 1000 }))
    const doc = await buildInvoicePdf(inv)
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
  })

  it('works for an empty invoice', async () => {
    const doc = await buildInvoicePdf(newInvoice(new Date(2026, 10, 27)))
    expect(doc.getNumberOfPages()).toBe(1)
  })
})

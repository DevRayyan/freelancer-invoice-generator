import { describe, expect, it } from 'vitest'
import { addDays, calculate, formatDate, money, newInvoice, nextInvoice, nextInvoiceNumber, parseDraft, toDateInput } from './invoice'

const items = (...rows: [number, number][]) => rows.map(([qty, rate], i) => ({ id: String(i), description: '', qty, rate }))

describe('calculate', () => {
  it('adds up line totals', () => {
    const t = calculate({ items: items([2, 1500], [1, 999.5]), discountType: 'percent', discount: 0, taxRate: 0 })
    expect(t.lines).toEqual([300000, 99950])
    expect(t.subtotal).toBe(399950)
    expect(t.total).toBe(399950)
  })

  it('does not drift on 0.1 + 0.2 style amounts', () => {
    const t = calculate({ items: items([1, 0.1], [1, 0.2]), discountType: 'percent', discount: 0, taxRate: 0 })
    expect(t.subtotal).toBe(30)
  })

  it('applies a percent discount before tax', () => {
    const t = calculate({ items: items([1, 1000]), discountType: 'percent', discount: 10, taxRate: 18 })
    expect(t.discount).toBe(10000)
    expect(t.taxable).toBe(90000)
    expect(t.tax).toBe(16200)
    expect(t.total).toBe(106200)
  })

  it('applies a flat discount and never goes below zero', () => {
    const t = calculate({ items: items([1, 100]), discountType: 'amount', discount: 500, taxRate: 10 })
    expect(t.discount).toBe(10000)
    expect(t.total).toBe(0)
  })

  it('ignores negative and non-numeric input', () => {
    const t = calculate({ items: items([-3, 50], [NaN, 20]), discountType: 'percent', discount: -5, taxRate: -2 })
    expect(t.total).toBe(0)
  })

  it('caps a percent discount at 100', () => {
    const t = calculate({ items: items([1, 100]), discountType: 'percent', discount: 250, taxRate: 0 })
    expect(t.total).toBe(0)
  })
})

describe('invoice numbers', () => {
  it('keeps zero padding', () => {
    expect(nextInvoiceNumber('INV-009')).toBe('INV-010')
    expect(nextInvoiceNumber('INV-099')).toBe('INV-100')
  })

  it('handles other shapes', () => {
    expect(nextInvoiceNumber('2026/14')).toBe('2026/15')
    expect(nextInvoiceNumber('ABC')).toBe('ABC-2')
    expect(nextInvoiceNumber('')).toBe('INV-001')
  })
})

describe('dates', () => {
  it('adds days across a month end', () => {
    expect(addDays('2026-01-25', 14)).toBe('2026-02-08')
  })

  it('formats for display', () => {
    expect(formatDate('2026-11-27')).toBe('27 Nov 2026')
    expect(formatDate('')).toBe('')
  })

  it('builds a new invoice due in 14 days', () => {
    const inv = newInvoice(new Date(2026, 10, 27))
    expect(inv.issueDate).toBe('2026-11-27')
    expect(inv.dueDate).toBe('2026-12-11')
    expect(toDateInput(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('money', () => {
  it('formats with the currency code', () => {
    expect(money(150050, 'USD')).toBe('USD 1,500.50')
    expect(money(100000, 'PKR')).toContain('PKR')
  })
})

describe('nextInvoice', () => {
  it('keeps business details and clears the client', () => {
    const a = newInvoice(new Date(2026, 10, 27))
    a.number = 'INV-007'
    a.from.name = 'Sara Khan'
    a.to.name = 'Acme'
    a.items[0].description = 'Logo design'
    a.payment = 'IBAN 123'
    const b = nextInvoice(a, new Date(2026, 11, 1))
    expect(b.number).toBe('INV-008')
    expect(b.from.name).toBe('Sara Khan')
    expect(b.payment).toBe('IBAN 123')
    expect(b.to.name).toBe('')
    expect(b.items[0].description).toBe('')
    expect(b.issueDate).toBe('2026-12-01')
  })
})

describe('parseDraft', () => {
  it('returns a fresh invoice for empty or broken input', () => {
    expect(parseDraft(null).number).toBe('INV-001')
    expect(parseDraft('{not json').number).toBe('INV-001')
    expect(parseDraft('42').number).toBe('INV-001')
  })

  it('keeps valid fields and fixes wrong types', () => {
    const d = parseDraft(JSON.stringify({ number: 'INV-5', currency: 'XXX', taxRate: 'a', items: [{ description: 'x', qty: 2, rate: 'oops' }] }))
    expect(d.number).toBe('INV-5')
    expect(d.currency).toBe('PKR')
    expect(d.taxRate).toBe(0)
    expect(d.items[0]).toMatchObject({ description: 'x', qty: 2, rate: 0 })
  })
})

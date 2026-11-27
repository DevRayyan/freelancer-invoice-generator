import { describe, expect, it } from 'vitest'
import { snapshot, applyUpdates, parseReply, systemPrompt, toNumber, validDate } from './assistant'
import { newInvoice } from './invoice'

const base = () => newInvoice(new Date(2026, 10, 27))

describe('toNumber', () => {
  it('accepts plain numbers and numeric text', () => {
    expect(toNumber(50000)).toBe(50000)
    expect(toNumber('50,000')).toBe(50000)
    expect(toNumber('12.5')).toBe(12.5)
  })

  it('rejects everything else', () => {
    expect(toNumber('50k')).toBeUndefined()
    expect(toNumber(-5)).toBeUndefined()
    expect(toNumber(NaN)).toBeUndefined()
    expect(toNumber(null)).toBeUndefined()
    expect(toNumber('')).toBeUndefined()
  })
})

describe('validDate', () => {
  it('accepts real dates only', () => {
    expect(validDate('2026-12-07')).toBe('2026-12-07')
    expect(validDate('2026-02-30')).toBeUndefined()
    expect(validDate('07/12/2026')).toBeUndefined()
    expect(validDate(20261207)).toBeUndefined()
  })
})

describe('parseReply', () => {
  it('reads the reply and keeps updates for checking', () => {
    const r = parseReply('{"reply":"Done.","updates":{"taxRate":5}}')
    expect(r.reply).toBe('Done.')
    expect(r.updates).toEqual({ taxRate: 5 })
  })

  it('reads JSON inside a code fence', () => {
    expect(parseReply('```json\n{"reply":"Hi","updates":{}}\n```').reply).toBe('Hi')
  })

  it('throws when there is no JSON', () => {
    expect(() => parseReply('sorry')).toThrow()
  })
})

describe('applyUpdates', () => {
  it('fills the client and items from a typical answer', () => {
    const inv = base()
    const { patch, changes } = applyUpdates(inv, {
      to: { name: 'Webally' },
      items: [{ description: 'Website development', qty: 1, rate: '50,000' }],
      taxRate: 5,
      dueDate: '2026-12-07',
    })
    expect(patch.to?.name).toBe('Webally')
    expect(patch.items?.[0]).toMatchObject({ description: 'Website development', qty: 1, rate: 50000 })
    expect(patch.items?.[0].id).toBe(inv.items[0].id)
    expect(patch.taxRate).toBe(5)
    expect(patch.dueDate).toBe('2026-12-07')
    expect(changes).toEqual(['client', 'dates', '1 item', 'tax'])
  })

  it('merges party fields without wiping the others', () => {
    const inv = base()
    inv.to = { name: 'Old', email: 'a@b.c', phone: '', address: '' }
    const { patch } = applyUpdates(inv, { to: { name: 'New' } })
    expect(patch.to).toEqual({ name: 'New', email: 'a@b.c', phone: '', address: '' })
  })

  it('ignores junk, wrong types and unknown keys', () => {
    const inv = base()
    const { patch, changes } = applyUpdates(inv, {
      currency: 'XYZ',
      taxRate: 'lots',
      issueDate: '2026-13-45',
      discount: { type: 'weird', value: 5 },
      items: 'nope',
      hacker: '<script>',
    })
    expect(patch).toEqual({})
    expect(changes).toEqual([])
  })

  it('returns nothing for non-objects', () => {
    expect(applyUpdates(base(), null).changes).toEqual([])
    expect(applyUpdates(base(), 'x').changes).toEqual([])
    expect(applyUpdates(base(), [1]).changes).toEqual([])
  })

  it('caps percent values and accepts known currencies in any case', () => {
    const { patch } = applyUpdates(base(), { currency: 'usd', taxRate: 250, discount: { type: 'percent', value: 400 } })
    expect(patch.currency).toBe('USD')
    expect(patch.taxRate).toBe(100)
    expect(patch.discount).toBe(100)
  })

  it('does not report a change when the value is the same', () => {
    const inv = base()
    inv.taxRate = 5
    expect(applyUpdates(inv, { taxRate: 5 }).changes).toEqual([])
  })

  it('drops empty items and keeps the old list if the new one is empty', () => {
    const inv = base()
    expect(applyUpdates(inv, { items: [{ description: '', qty: 1, rate: 0 }] }).patch.items).toBeUndefined()
  })

  it('defaults qty to 1 and rate to 0 for a half-filled item', () => {
    const { patch } = applyUpdates(base(), { items: [{ description: 'Logo design' }] })
    expect(patch.items?.[0]).toMatchObject({ qty: 1, rate: 0 })
  })
})

describe('prompt and snapshot', () => {
  it('puts today in the prompt', () => {
    expect(systemPrompt('2026-11-27')).toContain('2026-11-27')
  })

  it('leaves the logo out of what the assistant sees', () => {
    const inv = base()
    inv.logo = 'data:image/png;base64,AAAA'
    expect(JSON.stringify(snapshot(inv))).not.toContain('base64')
  })
})

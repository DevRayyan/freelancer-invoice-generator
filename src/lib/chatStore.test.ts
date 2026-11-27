import { describe, expect, it } from 'vitest'
import { dayKey, dayLabel, parseBubbles, timeLabel, withDaySeparators, type Bubble } from './chatStore'

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const NOW = at(2026, 11, 27, 23, 13)

describe('dayLabel', () => {
  it('says Today and Yesterday', () => {
    expect(dayLabel(at(2026, 11, 27, 0, 5), NOW)).toBe('Today')
    expect(dayLabel(at(2026, 11, 26, 23, 59), NOW)).toBe('Yesterday')
  })

  it('shows a date for anything older', () => {
    expect(dayLabel(at(2026, 11, 25), NOW)).toBe('25 Nov 2026')
  })

  it('treats yesterday correctly across a month end', () => {
    expect(dayLabel(at(2026, 11, 30), at(2026, 12, 1, 9))).toBe('Yesterday')
  })
})

describe('timeLabel and dayKey', () => {
  it('formats the time with am or pm', () => {
    expect(timeLabel(at(2026, 11, 27, 23, 13))).toMatch(/^11:13\sPM$/)
    expect(timeLabel(at(2026, 11, 27, 9, 5))).toMatch(/^9:05\sAM$/)
  })

  it('builds a local day key', () => {
    expect(dayKey(at(2026, 1, 5))).toBe('2026-01-05')
  })
})

describe('withDaySeparators', () => {
  const b = (text: string, when?: number): Bubble => ({ role: 'user', text, at: when })

  it('adds one separator per day, before its first message', () => {
    const rows = withDaySeparators([b('a', at(2026, 11, 26, 10)), b('b', at(2026, 11, 26, 11)), b('c', at(2026, 11, 27, 9))], NOW)
    expect(rows.map((r) => (r.kind === 'day' ? `[${r.label}]` : r.bubble?.text))).toEqual(['[Yesterday]', 'a', 'b', '[Today]', 'c'])
  })

  it('gives messages without a time no separator', () => {
    const rows = withDaySeparators([b('old'), b('new', at(2026, 11, 27, 9))], NOW)
    expect(rows.map((r) => (r.kind === 'day' ? `[${r.label}]` : r.bubble?.text))).toEqual(['old', '[Today]', 'new'])
  })

  it('returns nothing for an empty chat', () => {
    expect(withDaySeparators([], NOW)).toEqual([])
  })
})

describe('parseBubbles', () => {
  it('restores a saved chat with times', () => {
    const out = parseBubbles(JSON.stringify([{ role: 'user', text: 'hello', at: 1700000000000 }, { role: 'assistant', text: 'hi', changes: ['client'], notice: 'x' }]))
    expect(out[0]).toMatchObject({ role: 'user', text: 'hello', at: 1700000000000 })
    expect(out[1]).toMatchObject({ role: 'assistant', text: 'hi', changes: ['client'], notice: 'x' })
    expect(out[1].at).toBeUndefined()
  })

  it('returns an empty chat for missing or broken data', () => {
    expect(parseBubbles(null)).toEqual([])
    expect(parseBubbles('{nope')).toEqual([])
    expect(parseBubbles('{"a":1}')).toEqual([])
  })

  it('drops entries with a wrong role or empty text, and bad times', () => {
    const out = parseBubbles(JSON.stringify([{ role: 'system', text: 'x' }, { role: 'user', text: '' }, null, { role: 'user', text: 'ok', at: 'yesterday' }]))
    expect(out).toHaveLength(1)
    expect(out[0].at).toBeUndefined()
  })

  it('keeps only the latest 60', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ role: 'user', text: `m${i}` }))
    const out = parseBubbles(JSON.stringify(many))
    expect(out).toHaveLength(60)
    expect(out[59].text).toBe('m99')
  })
})

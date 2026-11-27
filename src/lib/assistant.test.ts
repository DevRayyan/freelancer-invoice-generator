import { describe, expect, it } from 'vitest'
import { snapshot, applyReply, applyUpdates, parseReply, systemPrompt, toNumber, validDate, type Reply } from './assistant'
import { clearInvoice, missingFields, newInvoice } from './invoice'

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
    expect(r.actions).toEqual([])
  })

  it('keeps only known actions', () => {
    const r = parseReply('{"reply":"ok","updates":{},"actions":["download","format_disk","clear"]}')
    expect(r.actions).toEqual(['clear', 'download'])
    expect(parseReply('{"reply":"ok","actions":"clear"}').actions).toEqual([])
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

const reply = (over: Partial<Reply>): Reply => ({ reply: 'ok', updates: {}, actions: [], ...over })
const filled = () => {
  const inv = base()
  inv.number = 'INV-007'
  inv.from.name = 'Sara Khan'
  inv.to.name = 'Webally'
  inv.payment = 'IBAN 123'
  inv.items = [{ id: 'a', description: 'Website', qty: 1, rate: 50000 }]
  return inv
}
const today = new Date(2026, 10, 27)

describe('clearInvoice', () => {
  it('clears the work and keeps the business details and the number', () => {
    const c = clearInvoice(filled(), today)
    expect(c.to.name).toBe('')
    expect(c.items).toHaveLength(1)
    expect(c.items[0].description).toBe('')
    expect(c.from.name).toBe('Sara Khan')
    expect(c.payment).toBe('IBAN 123')
    expect(c.number).toBe('INV-007')
  })
})

describe('missingFields', () => {
  it('lists what an empty invoice lacks', () => {
    const m = missingFields(base())
    expect(m).toContain('your name or business name')
    expect(m).toContain('the client name')
    expect(m).toContain('the description of item 1')
  })

  it('asks for a price when an item has none', () => {
    const inv = filled()
    inv.items[0].rate = 0
    expect(missingFields(inv)).toEqual(['the price of item 1 ("Website")'])
  })

  it('notices an empty issue date', () => {
    const inv = filled()
    inv.issueDate = ''
    expect(missingFields(inv)).toEqual(['the issue date'])
  })

  it('is empty for a complete invoice', () => {
    expect(missingFields(filled())).toEqual([])
  })
})

describe('applyReply', () => {
  it('clear really clears', () => {
    const r = applyReply(filled(), reply({ actions: ['clear'] }), today)
    expect(r.next.to.name).toBe('')
    expect(r.next.items[0].description).toBe('')
    expect(r.changes).toContain('cleared the client and items')
  })

  it('new_invoice counts the number up', () => {
    const r = applyReply(filled(), reply({ actions: ['new_invoice'] }), today)
    expect(r.next.number).toBe('INV-008')
    expect(r.next.to.name).toBe('')
  })

  it('applies updates on top of a clear', () => {
    const r = applyReply(filled(), reply({ actions: ['clear'], updates: { to: { name: 'Ali' }, items: [{ description: 'Logo', qty: 1, rate: 100 }] } }), today)
    expect(r.next.to.name).toBe('Ali')
    expect(r.next.items[0].description).toBe('Logo')
  })

  it('sets the currency from a dollar amount update', () => {
    const r = applyReply(filled(), reply({ updates: { currency: 'USD', items: [{ description: 'Website', qty: 1, rate: 1000 }] } }), today)
    expect(r.next.currency).toBe('USD')
    expect(r.next.items[0].rate).toBe(1000)
  })

  it('downloads a complete invoice', () => {
    const r = applyReply(filled(), reply({ actions: ['download'] }), today)
    expect(r.download).toBe(true)
    expect(r.notice).toBeUndefined()
  })

  it('refuses to download an empty invoice and says why', () => {
    const r = applyReply(base(), reply({ actions: ['download'] }), today)
    expect(r.download).toBe(false)
    expect(r.notice).toMatch(/total is 0/)
  })

  it('refuses to download when something is still missing', () => {
    const inv = filled()
    inv.to.name = ''
    const r = applyReply(inv, reply({ actions: ['download'] }), today)
    expect(r.download).toBe(false)
    expect(r.notice).toMatch(/client name/)
  })

  it('downloads after updates in the same reply fill the gap', () => {
    const inv = filled()
    inv.to.name = ''
    const r = applyReply(inv, reply({ actions: ['download'], updates: { to: { name: 'Ali' } } }), today)
    expect(r.download).toBe(true)
  })

  it('returns the same object when nothing changes', () => {
    const inv = filled()
    expect(applyReply(inv, reply({}), today).next).toBe(inv)
  })
})


import { vi } from 'vitest'
import { askAssistant, type AssistantTurn } from './assistant'

describe('askAssistant sends the earlier chat as context', () => {
  const capture = async (history: AssistantTurn[]) => {
    let body: { messages: { role: string; content: string }[] } | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        body = JSON.parse(init.body)
        return new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"ok","updates":{},"actions":[]}' } }] }), { status: 200 })
      }),
    )
    await askAssistant('k', 'm', history, 'latest message', base(), '2026-11-27')
    vi.unstubAllGlobals()
    return body!.messages
  }

  it('puts the system prompt first, then the history in order, then the new message with the invoice', async () => {
    const msgs = await capture([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'reply one' },
    ])
    expect(msgs.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user'])
    expect(msgs[1].content).toBe('first')
    expect(msgs[2].content).toBe('reply one')
    expect(msgs[3].content).toContain('CURRENT INVOICE')
    expect(msgs[3].content).toContain('latest message')
    expect(msgs[3].content).toContain('MISSING')
  })

  it('sends only the last 24 earlier messages, newest kept', async () => {
    const history: AssistantTurn[] = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }))
    const msgs = await capture(history)
    const earlier = msgs.slice(1, -1)
    expect(earlier).toHaveLength(24)
    expect(earlier[0].content).toBe('m16')
    expect(earlier[23].content).toBe('m39')
  })
})

import { colourName, fixAccent, isHexColor, parseDraft } from './invoice'
import { GroqError } from './groq'

describe('colours', () => {
  it('knows what a hex colour looks like', () => {
    expect(isHexColor('#1D4ED8')).toBe(true)
    expect(isHexColor(' #1d4ed8 ')).toBe(true)
    expect(isHexColor('blue')).toBe(false)
    expect(isHexColor('#fff')).toBe(false)
    expect(isHexColor(123)).toBe(false)
  })

  it('leaves a dark colour alone and darkens a light one so white text stays readable', () => {
    expect(fixAccent('#1d4ed8')).toBe('#1D4ED8')
    const yellow = fixAccent('#FFEB3B')
    expect(yellow).not.toBe('#FFEB3B')
    const n = parseInt(yellow.slice(1), 16)
    // Much darker than the pale input: no channel is above the original, and the brightest one dropped.
    expect(Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255)).toBeLessThan(235)
    expect(fixAccent('#FFFFFF')).not.toBe('#FFFFFF')
  })

  it('names palette colours and shows other colours as hex', () => {
    expect(colourName('#1d4ed8')).toBe('Blue')
    expect(colourName('#ABCDEF')).toBe('#ABCDEF')
  })

  it('applies an accent from the assistant and fixes a pale one', () => {
    const inv = base()
    const { patch, changes } = applyUpdates(inv, { accent: '#047857' })
    expect(patch.accent).toBe('#047857')
    expect(changes).toEqual(['colour'])
    expect(applyUpdates(inv, { accent: '#ffff00' }).patch.accent).not.toBe('#ffff00')
    expect(applyUpdates(inv, { accent: 'green' }).patch).toEqual({})
    expect(applyUpdates(inv, { accent: inv.accent }).changes).toEqual([])
  })

  it('keeps a custom accent when a saved draft is read back', () => {
    expect(parseDraft(JSON.stringify({ accent: '#0F766E' })).accent).toBe('#0F766E')
    expect(parseDraft(JSON.stringify({ accent: 'red' })).accent).toBe('#C2410C')
  })

  it('shows the palette when the assistant asks for it', () => {
    const r = applyReply(base(), { reply: 'Pick one', updates: {}, actions: ['show_colors'] }, new Date(2026, 10, 27))
    expect(r.showColors).toBe(true)
    expect(r.changes).toEqual([])
    expect(applyReply(base(), { reply: 'x', updates: {}, actions: [] }, new Date(2026, 10, 27)).showColors).toBe(false)
  })

  it('parses the new action name', () => {
    expect(parseReply('{"reply":"ok","actions":["show_colors","oops"]}').actions).toEqual(['show_colors'])
  })
})

describe('askAssistant retry', () => {
  it('asks again without JSON mode when Groq fails to generate JSON', async () => {
    const calls: { response_format?: unknown }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        const body = JSON.parse(init.body)
        calls.push(body)
        if (body.response_format) {
          return new Response(JSON.stringify({ error: { message: "Failed to generate JSON. Please adjust your prompt. See 'failed_generation' for more details." } }), { status: 400 })
        }
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Sure: {"reply":"Pick a colour","updates":{},"actions":["show_colors"]}' } }] }), { status: 200 })
      }),
    )
    const r = await askAssistant('k', 'm', [], 'invoice colour change karo', base(), '2026-11-27')
    vi.unstubAllGlobals()
    expect(calls).toHaveLength(2)
    expect(calls[0].response_format).toBeTruthy()
    expect(calls[1].response_format).toBeUndefined()
    expect(r.actions).toEqual(['show_colors'])
  })

  it('does not retry on other errors', async () => {
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        n++
        return new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 })
      }),
    )
    await expect(askAssistant('k', 'm', [], 'hi', base(), '2026-11-27')).rejects.toBeInstanceOf(GroqError)
    vi.unstubAllGlobals()
    expect(n).toBe(1)
  })
})

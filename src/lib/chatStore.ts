export interface Bubble {
  role: 'user' | 'assistant'
  text: string
  /** When it was sent, in milliseconds. Messages saved before this existed have none. */
  at?: number
  /** What the assistant did, shown under its reply. */
  changes?: string[]
  /** Why something asked for was not done. */
  notice?: string
  error?: boolean
  /** A colour palette to pick from, shown in the chat. Not sent to the model. */
  palette?: boolean
}

export const CHAT_KEY = 'fig-chat'
export const MAX_SAVED = 60

/** Reads the saved chat back. Anything that does not look right is dropped. */
export function parseBubbles(raw: string | null): Bubble[] {
  if (!raw) return []
  try {
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data
      .filter((b): b is Bubble => b && (b.role === 'user' || b.role === 'assistant') && typeof b.text === 'string' && b.text.length > 0)
      .map((b) => ({
        role: b.role,
        text: b.text.slice(0, 2000),
        at: typeof b.at === 'number' && Number.isFinite(b.at) && b.at > 0 ? b.at : undefined,
        changes: Array.isArray(b.changes) ? b.changes.filter((c: unknown) => typeof c === 'string') : undefined,
        notice: typeof b.notice === 'string' ? b.notice : undefined,
        error: b.error === true ? true : undefined,
        palette: b.palette === true ? true : undefined,
      }))
      .slice(-MAX_SAVED)
  } catch {
    return []
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The local calendar day of a timestamp, for example "2026-11-27". */
export function dayKey(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Today", "Yesterday", or a date like "25 Nov 2026". */
export function dayLabel(at: number, now = Date.now()): string {
  if (dayKey(at) === dayKey(now)) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (dayKey(at) === dayKey(yesterday.getTime())) return 'Yesterday'
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "11:13 PM" */
export function timeLabel(at: number): string {
  return new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export interface Row {
  kind: 'day' | 'message'
  key: string
  label?: string
  bubble?: Bubble
}

/** Puts a day separator before the first message of each day. Messages without a time get none. */
export function withDaySeparators(bubbles: Bubble[], now = Date.now()): Row[] {
  const rows: Row[] = []
  let lastDay = ''
  bubbles.forEach((bubble, i) => {
    if (bubble.at) {
      const day = dayKey(bubble.at)
      if (day !== lastDay) {
        rows.push({ kind: 'day', key: `day-${day}-${i}`, label: dayLabel(bubble.at, now) })
        lastDay = day
      }
    }
    rows.push({ kind: 'message', key: `m-${i}`, bubble })
  })
  return rows
}

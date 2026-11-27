export interface Bubble {
  role: 'user' | 'assistant'
  text: string
  /** What the assistant did, shown under its reply. */
  changes?: string[]
  /** Why something asked for was not done. */
  notice?: string
  error?: boolean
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
        changes: Array.isArray(b.changes) ? b.changes.filter((c: unknown) => typeof c === 'string') : undefined,
        notice: typeof b.notice === 'string' ? b.notice : undefined,
        error: b.error === true ? true : undefined,
      }))
      .slice(-MAX_SAVED)
  } catch {
    return []
  }
}

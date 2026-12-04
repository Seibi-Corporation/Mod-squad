export type Row = { role: 'user' | 'assistant'; text: string }

// A turn is many rows, most of them tool calls with no words.
export const ROWS = 200
const COUNT = 4
const HEAD = 350
const TAIL = 150

function trim(text: string): string {
  if (text.length <= HEAD + TAIL) return text
  return `${text.slice(0, HEAD)} [...] ${text.slice(-TAIL)}`
}

/** The last messages with words: no tool output, no notices of the app. */
export function lastMessages(rows: readonly Row[]): Row[] {
  const messages: Row[] = []
  for (const row of rows) {
    const text = row.text
      .replace(/<system-reminder>[^]*?<[/]system-reminder>/g, '')
      .trim()
    // Command echoes and task notices are tagged; a person's words are not.
    if (text === '' || text.startsWith('<')) continue
    // Of one answer's several texts, the last is the one that sums it up.
    if (row.role === 'assistant' && messages.at(-1)?.role === 'assistant') {
      messages.pop()
    }
    messages.push({ role: row.role, text: trim(text) })
  }
  return messages.slice(-COUNT)
}

export function chat(rows: readonly Row[]): string {
  const lines = lastMessages(rows).map(
    row => `[${row.role}] ${row.text.replace(/<[/]?(?:chat|draft)>/g, '')}`,
  )
  return lines.length === 0 ? '' : `<chat>\n${lines.join('\n')}\n</chat>\n`
}

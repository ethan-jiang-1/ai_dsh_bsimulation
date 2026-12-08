/**
 * The `_backlog` frontmatter dialect: flat `key: value` lines between two `---`
 * fences. Values are single-line strings; lists are comma-separated text. The
 * writer preserves key order and unknown keys, so `backlog:move` can update one
 * field without rewriting a card's metadata.
 */
import { formatScalar } from '../../checks/gates/lib.ts'

const FENCE = '---'

/** The text around the fence block, split at the closing fence. */
export interface FrontmatterSplit {
  head: string
  body: string
  /** The lines between the fences, without either fence. */
  lines: string[]
}

/** One parsed card header: flat keys in file order, plus any malformed lines. */
export interface FrontmatterParse {
  data: Record<string, string>
  order: string[]
  errors: string[]
  head: string
  body: string
}

/** Split a document at its `---` fences; `null` when the first line is not a fence. */
export function splitFrontmatter(text: string): FrontmatterSplit | null {
  const source = text
  const lines = source.split('\n')
  if (lines[0]?.trim() !== FENCE) return null
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === FENCE)
  if (end < 0) return null
  return {
    head: lines.slice(0, end + 1).join('\n'),
    body: lines.slice(end + 1).join('\n'),
    lines: lines.slice(1, end),
  }
}

/** Parse the flat header; a missing fence is `null`, malformed lines collect in `errors`. */
export function parseFrontmatter(text: string): FrontmatterParse | null {
  const split = splitFrontmatter(text)
  if (!split) return null
  const data: Record<string, string> = {}
  const order: string[] = []
  const errors: string[] = []
  for (const [index, line] of split.lines.entries()) {
    if (!line.trim() || /^\s*#/.test(line)) continue
    const match = line.match(/^([A-Za-z0-9_-]+):[ \t]*(.*)$/)
    if (!match) {
      errors.push(`frontmatter line ${index + 2} is not key: value`)
      continue
    }
    const key = match[1] ?? ''
    let value = (match[2] ?? '').trim()
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    if (key in data) errors.push(`frontmatter repeats ${key}`)
    data[key] = value
    order.push(key)
  }
  return { data, order, errors, head: split.head, body: split.body }
}

/** One flat key's value, or `null` when the document has no such header field. */
export function frontmatterValue(text: string, key: string): string | null {
  return parseFrontmatter(text)?.data[key] ?? null
}

/** Collapse a value to the single line the dialect permits. */
function oneLine(value: unknown): string {
  return formatScalar(value).replace(/\s*\n\s*/g, ' ').trim()
}

/**
 * Update/append/remove flat keys while preserving every line the caller did not
 * name. Returns the full text. A card without frontmatter gets a new block.
 */
export function setFrontmatter(
  text: string,
  updates: Record<string, unknown> = {},
  removals: readonly string[] = [],
): string {
  const source = text
  const split = splitFrontmatter(source)
  const remove = new Set(removals)
  const next = new Map(Object.entries(updates).map(([key, value]) => [key, oneLine(value)]))
  const lines: string[] = []
  const seen = new Set<string>()

  if (split) {
    for (const line of split.lines) {
      if (!line.trim() || /^\s*#/.test(line)) {
        lines.push(line)
        continue
      }
      const key = line.match(/^([A-Za-z0-9_-]+):/)?.[1]
      if (!key) {
        lines.push(line)
        continue
      }
      if (remove.has(key)) continue
      seen.add(key)
      if (next.has(key)) {
        lines.push(`${key}: ${next.get(key)}`)
        next.delete(key)
      } else {
        lines.push(line)
      }
    }
  }

  for (const [key, value] of next) lines.push(`${key}: ${value}`)
  const body = split ? split.body : source
  const bodyText = body.startsWith('\n') || body === '' ? body : `\n${body}`
  return `${FENCE}\n${lines.join('\n')}\n${FENCE}\n${bodyText}`
}

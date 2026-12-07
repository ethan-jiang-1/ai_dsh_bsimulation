import { asText } from '../../src/lib/value.ts'

/**
 * Small, read-only view of the profile's block-YAML patch.
 *
 * The pack only needs the `workspace-controller` row and a few id-presence
 * checks. It deliberately does not grow into a YAML parser: unsupported shapes
 * fail loudly instead of silently appending a second row.
 */

interface BlockEntryDraft {
  readonly id: string
  documentsDirectory: string | null
  disabled: boolean
}

/** Result of scanning a profile patch for one block row id. */
export interface BlockRowResult {
  readonly found: boolean
  readonly unsupported: string | null
  readonly id?: string | undefined
  readonly documentsDirectory?: string | null | undefined
  readonly disabled?: boolean | undefined
}

/** Result of removing selected top-level rows from a profile block patch. */
export interface RemoveRowsResult {
  readonly text: string
  readonly removed: string[]
  readonly kept: string[]
}

function stripScalar(raw: unknown): string {
  let value = asText(raw).trim()
  if (value.startsWith('"') || value.startsWith("'")) {
    const quote = value[0]
    let escaped = false
    for (let i = 1; i < value.length; i += 1) {
      const char = value[i]
      if (quote === '"' && char === '\\' && !escaped) {
        escaped = true
        continue
      }
      if (char === quote && !escaped) {
        value = value.slice(1, i)
        return value.replaceAll('\\"', '"').replaceAll("\\'", "'").replaceAll('\\\\', '\\')
      }
      escaped = false
    }
    return value.slice(1)
  }
  return value.replace(/\s+#.*$/, '').trim()
}

function indentation(line: string): number {
  return line.match(/^\s*/)?.[0].length ?? 0
}

function entryId(line: string): string | null {
  const match = /^-\s+id\s*:\s*(.*)$/.exec(line.trim())
  return match ? stripScalar(match[1]) : null
}

function splitLines(patch: unknown): string[] {
  return asText(patch).replace(/\r\n?/g, '\n').split('\n')
}

function flowWorkspaceRow(patch: unknown): boolean {
  return splitLines(patch)
    .some(line => /^\s*-\s*\{[^\n]*\bid\s*:\s*['"]?workspace-controller\b/.test(line))
}

function nonEmptyFlowArray(patch: unknown): boolean {
  const text = splitLines(patch)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#')) // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
    .join('\n')
  return text.startsWith('[') && text !== '[]' && !text.startsWith('[]')
}

/** Parse the last top-level row carrying `id`. */
export function findBlockRow(patch: unknown, id: string): BlockRowResult {
  if (nonEmptyFlowArray(patch)) {
    return { found: false, unsupported: 'flow-style root array' }
  }
  if (flowWorkspaceRow(patch) && id === 'workspace-controller') {
    return { found: false, unsupported: 'flow-style workspace-controller row' }
  }
  const lines = splitLines(patch)
  let current: BlockEntryDraft | null = null
  let result: BlockEntryDraft | null = null
  for (const line of lines) {
    const indent = indentation(line)
    if (indent === 0 && /^-\s+/.test(line)) {
      current = entryId(line) === id ? { id, documentsDirectory: null, disabled: false } : null
      if (current) result = current
      continue
    }
    if (!current) continue
    // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    if (indent === 0) {
      current = null
      continue
    }
    const docs = /^\s+documentsDirectory\s*:\s*(.*)$/.exec(line)
    if (docs) current.documentsDirectory = stripScalar(docs[1])
    const disabled = /^\s+disabled\s*:\s*(.*)$/.exec(line)
    if (disabled) current.disabled = /^(true|yes|on)$/i.test(stripScalar(disabled[1]))
  }
  return { found: Boolean(result), ...(result ?? {}), unsupported: null }
}

/** True when a top-level block row names `id` (quoted or unquoted). */
export function hasBlockRow(patch: unknown, id: string): boolean {
  return findBlockRow(patch, id).found
}

interface RawBlock {
  readonly lines: string[]
}

/** Split a block patch into its header lines and its top-level rows. */
function splitRows(patch: unknown): { readonly head: string[]; readonly blocks: RawBlock[] } {
  const head: string[] = []
  const blocks: RawBlock[] = []
  let current: RawBlock | null = null
  for (const line of splitLines(patch)) {
    if (indentation(line) === 0 && /^-\s+/.test(line)) {
      current = { lines: [line] }
      blocks.push(current)
      continue
    }
    if (current) current.lines.push(line)
    else head.push(line)
  }
  return { head, blocks }
}

function joinRows(head: readonly string[], blocks: readonly RawBlock[]): string {
  const header = head.join('\n').trimEnd()
  const body = blocks.map(block => block.lines.join('\n').trimEnd()).filter(Boolean).join('\n\n')
  // An emptied patch must stay a top-level array: the host refuses a comments-only
  // overlay with "must be a top-level YAML array of loader patch entries".
  if (!body) return `${header ? `${header}\n` : ''}[]\n`
  return `${header ? `${header}\n\n` : ''}${body}\n`
}

/**
 * Remove the top-level rows `shouldRemove(id, blockText)` accepts and keep every
 * other line as written. Returns the new text plus the ids removed and kept; the
 * caller decides whether to write, so an unchanged patch never touches disk.
 */
export function removeRows(
  patch: unknown,
  shouldRemove: (id: string, blockText: string) => boolean,
): RemoveRowsResult {
  if (nonEmptyFlowArray(patch)) throw new Error('unsupported profile patch: root is a non-empty flow array; use block entries')
  const { head, blocks } = splitRows(patch)
  const remaining: RawBlock[] = []
  const removed: string[] = []
  const kept: string[] = []
  for (const block of blocks) {
    const first = block.lines[0] ?? ''
    const id = entryId(first)
    if (id === null) {
      remaining.push(block)
      continue
    }
    if (shouldRemove(id, block.lines.join('\n').trimEnd())) {
      removed.push(id)
      continue
    }
    kept.push(id)
    remaining.push(block)
  }
  return {
    text: removed.length === 0 ? asText(patch) : joinRows(head, remaining),
    removed,
    kept,
  }
}

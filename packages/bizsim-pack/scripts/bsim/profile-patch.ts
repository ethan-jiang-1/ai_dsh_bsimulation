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
  const value = asText(raw).trim()
  if (value.startsWith("'")) {
    let out = ''
    for (let i = 1; i < value.length; i += 1) {
      if (value[i] === "'") {
        if (value[i + 1] === "'") {
          out += "'"
          i += 1
          continue
        }
        return out
      }
      out += value[i] ?? ''
    }
    return value.slice(1)
  }
  if (value.startsWith('"')) {
    let out = ''
    for (let i = 1; i < value.length; i += 1) {
      if (value[i] === '\\' && i + 1 < value.length) {
        out += value[i + 1] ?? ''
        i += 1
        continue
      }
      if (value[i] === '"') return out
      out += value[i] ?? ''
    }
    return value.slice(1)
  }
  return value.replace(/\s+#.*$/, '').trim()
}

function indentation(line: string): number {
  return line.match(/^\s*/)?.[0].length ?? 0
}

function splitLines(patch: unknown): string[] {
  return asText(patch).replace(/\r\n?/g, '\n').split('\n')
}

function flowWorkspaceRow(patch: unknown): boolean {
  const text = splitLines(patch)
    .map(line => (line.trim().charAt(0) === '#' ? '' : line))
    .join('\n')
  return /^\s*-\s*\{[\s\S]*?\bid\s*:\s*['"]?workspace-controller\b/m.test(text)
}

function nonEmptyFlowArray(patch: unknown): boolean {
  const text = splitLines(patch)
    .map(line => line.trim())
    .filter(line => line && line !== '---' && line !== '...' && !line.startsWith('#')) // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
    .join('\n')
  return text.startsWith('[') && text !== '[]' && !text.startsWith('[]')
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
    if (indentation(line) === 0 && /^-(?:\s|$)/.test(line)) {
      current = { lines: [line] }
      blocks.push(current)
      continue
    }
    if (current) current.lines.push(line)
    else head.push(line)
  }
  return { head, blocks }
}

function blockTopFields(block: RawBlock): Map<string, string> {
  const entries: Array<{ readonly indent: number; readonly text: string }> = []
  const first = block.lines[0] ?? ''
  const dashMatch = /^(\s*-\s*)/.exec(first)
  const inlineIndent = dashMatch?.[1]?.length ?? 2
  const inline = first.replace(/^\s*-\s?/, '').trim()
  if (inline !== '') entries.push({ indent: inlineIndent, text: inline })
  for (let index = 1; index < block.lines.length; index += 1) {
    const line = block.lines[index] ?? ''
    const text = line.trim()
    if (text === '' || text.charAt(0) === '#') continue
    entries.push({ indent: indentation(line), text })
  }
  if (entries.length === 0) return new Map()
  const base = entries.reduce((lowest, entry) => Math.min(lowest, entry.indent), entries[0]?.indent ?? 0)
  const fields = new Map<string, string>()
  for (const entry of entries) {
    if (entry.indent !== base) continue
    const match = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(entry.text)
    if (!match) continue
    const key = (match[1] ?? '').toLowerCase()
    if (!fields.has(key)) fields.set(key, match[2] ?? '')
  }
  return fields
}

function blockId(block: RawBlock): string | null {
  const raw = blockTopFields(block).get('id')
  return raw === undefined ? null : stripScalar(raw)
}

function blockDocumentsDirectory(block: RawBlock): string | null {
  const top = blockTopFields(block).get('documentsdirectory')
  if (top !== undefined) return stripScalar(top)
  let inConfig = false
  let configIndent = -1
  let childIndent = -1
  for (let i = 1; i < block.lines.length; i += 1) {
    const raw = block.lines[i] ?? ''
    const text = raw.trim()
    if (text === '' || text.charAt(0) === '#') continue
    const indent = indentation(raw)
    if (!inConfig) {
      if (/^config\s*:\s*$/.test(text)) {
        inConfig = true
        configIndent = indent
      }
      continue
    }
    if (indent <= configIndent) {
      inConfig = false
      childIndent = -1
      continue
    }
    if (childIndent < 0) childIndent = indent
    if (indent !== childIndent) continue
    const match = /^documentsDirectory\s*:\s*(.*)$/.exec(text)
    if (match) return stripScalar(match[1])
  }
  return null
}

function blockDisabled(block: RawBlock): boolean {
  const raw = blockTopFields(block).get('disabled')
  return raw !== undefined && /^(true|yes|on)$/i.test(stripScalar(raw))
}

function toBlockEntry(block: RawBlock): BlockEntryDraft | null {
  const id = blockId(block)
  if (id === null) return null
  return { id, documentsDirectory: blockDocumentsDirectory(block), disabled: blockDisabled(block) }
}

/** Parse the last top-level row carrying `id`. */
export function findBlockRow(patch: unknown, id: string): BlockRowResult {
  if (nonEmptyFlowArray(patch)) {
    return { found: false, unsupported: 'flow-style root array' }
  }
  if (flowWorkspaceRow(patch) && id === 'workspace-controller') {
    return { found: false, unsupported: 'flow-style workspace-controller row' }
  }
  const { blocks } = splitRows(patch)
  let result: BlockEntryDraft | null = null
  for (const block of blocks) {
    const entry = toBlockEntry(block)
    if (entry?.id === id) result = entry
  }
  return { found: Boolean(result), ...(result ?? {}), unsupported: null }
}

/** True when a top-level block row names `id` (quoted or unquoted). */
export function hasBlockRow(patch: unknown, id: string): boolean {
  return findBlockRow(patch, id).found
}

function joinRows(head: readonly string[], blocks: readonly RawBlock[]): string {
  const header = head.join('\n').trimEnd()
  const body = blocks.map(block => block.lines.join('\n').trimEnd()).filter(Boolean).join('\n\n')
  // An emptied patch must stay a top-level array: the host refuses a comments-only
  // overlay with "must be a top-level YAML array of loader patch entries".
  const hasEntry = blocks.some(block => block.lines.some(line => /^-\s|^-$/.test(line.trim())))
  if (!body || !hasEntry) {
    const combined = [header, body].filter(Boolean).join('\n')
    return `${combined ? `${combined}\n` : ''}[]\n`
  }
  return `${header ? `${header}\n\n` : ''}${body}\n`
}

function splitTrailingTrivia(lines: readonly string[]): { readonly body: string[]; readonly trivia: string[] } {
  let end = lines.length
  while (end > 1) {
    const text = (lines[end - 1] ?? '').trim()
    if (text !== '' && text.charAt(0) !== '#') break
    end -= 1
  }
  return { body: lines.slice(0, end), trivia: lines.slice(end) }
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
    const id = blockId(block)
    if (id === null) {
      remaining.push(block)
      continue
    }
    const { body, trivia } = splitTrailingTrivia(block.lines)
    if (shouldRemove(id, body.join('\n').trimEnd())) {
      removed.push(id)
      if (trivia.some(line => line.trim() !== '')) remaining.push({ lines: trivia.filter(line => line.trim() !== '') })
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

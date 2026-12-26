/**
 * Single-source projection from `basis/basis.json` into the `## Basis Items`
 * table of `basis/BASIS.md`. Preserves every sibling section and prose line
 * verbatim and fails closed on disallowed phases, frozen digests, broken
 * Markdown grammar, or symlinks.
 */
import { findSection, isPlaceholderBlock, normalizeLines, parseDocument, tableOf } from './document.ts'
import { describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { withGuardedCaseLock } from './state.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'
import { writeAtomic } from './write.ts'

/** Canonical column order emitted by `renderBasisItemsTable`. */
export const BASIS_TABLE_COLUMNS = [
  'basis_id',
  'role',
  'source_ref',
  'value_kind',
  'value',
  'unit',
  'time_scope',
  'materiality',
  'use_mode',
  'status',
  'confidence',
  'frame_ref',
  'route_or_revisit',
] as const

const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

/** Result returned by `writeBasisProjection`. */
export type BasisProjectionWriteResult =
  | { readonly ok: true; readonly count: number; readonly file: 'basis/BASIS.md' }
  | { readonly ok: false; readonly errors: readonly string[] }

/** Result returned by `previewBasisProjection`. */
export type BasisProjectionPreviewResult =
  | { readonly ok: true; readonly count: number; readonly table: string }
  | { readonly ok: false; readonly errors: readonly string[] }

function escapeMarkdownCell(raw: unknown): string {
  const text = raw === null || raw === undefined ? '' : asText(raw)
  return text
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/(\\*)\|/g, (_m, slashes: string) => `${slashes}${slashes}\\|`)
    .trim()
}

/**
 * Render `basis.json` items into the canonical 13-column GFM `## Basis Items` table.
 * @param items - Validated `basis.json` item objects.
 * @returns Multi-line Markdown table without trailing newline.
 */
export function renderBasisItemsTable(items: readonly Record<string, unknown>[]): string {
  const header = `| ${BASIS_TABLE_COLUMNS.join(' | ')} |`
  const divider = `|${BASIS_TABLE_COLUMNS.map(() => '---').join('|')}|`
  const rows = items.map(item => `| ${BASIS_TABLE_COLUMNS.map(col => escapeMarkdownCell(item[col])).join(' | ')} |`)
  return [header, divider, ...rows].join('\n')
}

/**
 * Replace only the `## Basis Items` table inside `basisMdText` using the G1–G21
 * document parser so unrelated sections and prose remain byte-for-byte intact.
 * Throws `GrammarError` on broken grammar, missing `## Basis Items`, or ambiguity.
 * @param basisMdText - Current contents of `basis/BASIS.md`.
 * @param items - Validated `basis.json` item objects.
 * @returns Projected Markdown content with a trailing newline.
 */
export function projectBasisItemsMarkdown(
  basisMdText: string,
  items: readonly Record<string, unknown>[],
): string {
  const lines = normalizeLines(basisMdText)
  const doc = parseDocument(basisMdText)
  const section = findSection(doc, 'Basis Items')
  if (!section) throw new Error('basis/BASIS.md is missing ## Basis Items section')
  const tableLines = renderBasisItemsTable(items).split('\n')
  const existing = tableOf(section)
  let nextLines: string[]
  if (existing) {
    nextLines = [
      ...lines.slice(0, existing.startLine),
      ...tableLines,
      ...lines.slice(existing.endLine),
    ]
  } else {
    const bodyText = lines.slice(section.bodyStart, section.bodyEnd).join('\n')
    const isEmptyOrPlaceholder = bodyText.trim() === '' || isPlaceholderBlock(bodyText, { allowTable: true })
    if (isEmptyOrPlaceholder) {
      nextLines = [
        ...lines.slice(0, section.bodyStart),
        '',
        ...tableLines,
        '',
        ...lines.slice(section.bodyEnd),
      ]
    } else {
      // Preserve authored intro prose and `###` subsections when inserting a missing table.
      const tail = lines.slice(section.bodyStart)
      while (tail.length > 0 && tail[0]?.trim() === '') tail.shift()
      nextLines = [
        ...lines.slice(0, section.bodyStart),
        '',
        ...tableLines,
        '',
        ...tail,
      ]
    }
  }
  const joined = nextLines.join('\n')
  return joined.endsWith('\n') ? joined : `${joined}\n`
}

function loadValidatedBasisItems(
  runDir: string,
): { readonly ok: true; readonly items: Record<string, unknown>[] } | { readonly ok: false; readonly errors: string[] } {
  const res = readJsonObject(runDir, 'basis/basis.json', { rejectSymlinks: true })
  if (!res.ok) {
    return {
      ok: false,
      errors: [res.status === 'absent' ? 'missing basis/basis.json' : `basis/basis.json: ${describeReadFailure(res)}`],
    }
  }
  const rawItems = res.value.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, errors: ['basis/basis.json items must be a non-empty array'] }
  }
  const items: Record<string, unknown>[] = []
  const seenIds = new Set<string>()
  const errors: string[] = []
  for (const [index, entry] of rawItems.entries()) {
    if (!isRecord(entry)) {
      errors.push(`basis/basis.json items[${index}] must be an object`)
      continue
    }
    if (typeof entry.basis_id !== 'string' || !/^B-\d+$/.test(entry.basis_id.trim())) {
      errors.push(`basis/basis.json items[${index}] has no B-* basis_id`)
      continue
    }
    const id = entry.basis_id.trim()
    if (seenIds.has(id)) {
      errors.push(`basis/basis.json items[${index}] duplicates basis_id ${id}`)
      continue
    }
    seenIds.add(id)
    items.push(entry)
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, items }
}

/**
 * Preview the rendered `## Basis Items` Markdown table read-only without locking or writing.
 * @param runDir - Run bundle directory.
 * @returns Rendered table text and row count, or validation errors.
 */
export function previewBasisProjection(runDir: string): BasisProjectionPreviewResult {
  const loaded = loadValidatedBasisItems(runDir)
  if (!loaded.ok) return loaded
  return {
    ok: true,
    count: loaded.items.length,
    table: renderBasisItemsTable(loaded.items),
  }
}

/**
 * Project `basis/basis.json` into `basis/BASIS.md ## Basis Items` under
 * `withGuardedCaseLock`, strictly before Basis freeze (`phase === 'basis'` and
 * `basis_digest === null`). Fails closed on symlinks and grammar faults.
 * @param runDir - Run bundle directory.
 * @returns Write outcome naming `basis/BASIS.md` or structured refusal errors.
 */
export function writeBasisProjection(runDir: string): BasisProjectionWriteResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (WRITE_BLOCKED_STATUSES.has(state.status) || state.phase === 'closed') {
      return {
        ok: false,
        errors: [`cannot write basis/BASIS.md: case is ${state.phase} (${state.status})`],
      }
    }
    if (state.phase !== 'basis') {
      const hint = state.phase === 'framed' ? ' (run `bsim advance <run> --to basis` first)' : ''
      return {
        ok: false,
        errors: [`cannot write basis/BASIS.md at phase "${state.phase}"${hint}; allowed only at phase "basis"`],
      }
    }
    if (state.basis_digest !== null) {
      return {
        ok: false,
        errors: ['cannot write basis/BASIS.md: basis is already frozen (basis_digest is set)'],
      }
    }
    const loaded = loadValidatedBasisItems(runDir)
    if (!loaded.ok) return loaded
    const mdRes = readTextResult(runDir, 'basis/BASIS.md', { rejectSymlinks: true })
    if (!mdRes.ok) {
      return {
        ok: false,
        errors: [mdRes.status === 'absent' ? 'missing basis/BASIS.md' : `basis/BASIS.md: ${describeReadFailure(mdRes)}`],
      }
    }
    let nextText: string
    try {
      nextText = projectBasisItemsMarkdown(mdRes.value, loaded.items)
    } catch (error) {
      return { ok: false, errors: [`basis/BASIS.md: ${errorMessageOf(error)}`] }
    }
    try {
      writeAtomic(runDir, 'basis/BASIS.md', nextText, { rejectSymlinks: true })
    } catch (error) {
      return { ok: false, errors: [`basis/BASIS.md: ${errorMessageOf(error)}`] }
    }
    return { ok: true, count: loaded.items.length, file: 'basis/BASIS.md' }
  })
}

import path from 'node:path'
import { assertContainedPath } from './paths.ts'
import { caseFiles } from './read.ts'
import { GrammarError, isPlaceholderText, type DocumentTable } from './document.ts'
import { sectionTable } from './md.ts'
import { errorMessageOf } from './value.ts'

/** The three declared rows; `conventions` is optional and free text. */
export const POSTURE_FIELDS = ['family', 'evidence', 'output'] as const
export const POSTURE_OPTIONAL_FIELDS = ['conventions'] as const
export const POSTURE_SOURCES = ['declared', 'derived', 'default'] as const
export const POSTURE_VALUES: Readonly<Record<string, readonly string[]>> = {
  family: [
    'underwriting',
    'strategic-positioning',
    'operational-feasibility',
    'decision-analysis',
    'diligence',
    'scenario-planning',
  ],
  evidence: ['bp_only', 'public_research', 'internal_data', 'named_human'],
  output: ['brief', 'one_pager', 'board_memo'],
}

export interface PostureRow {
  readonly field: string
  readonly value: string
  readonly source: string
  readonly note: string
}

export interface ParsedPosture {
  readonly present: boolean
  readonly rows: PostureRow[]
  readonly errors: string[]
}

function placeholder(value: string): boolean {
  return isPlaceholderText(value)
}

/**
 * Parse the `## Run posture` table from a frame. A run without the table is not
 * an error here: the frame gate decides whether the run's schema requires it.
 */
export function parsePosture(text: unknown): ParsedPosture {
  // The grammar owns duplicate headings (G8) and second tables (G13). This
  // reader used to detect both itself; keeping one copy is the point.
  let table: DocumentTable | null
  try {
    table = sectionTable(text, 'Run posture')
  } catch (error) {
    if (error instanceof GrammarError) return { present: true, rows: [], errors: [error.message] }
    throw error
  }
  if (!table) return { present: false, rows: [], errors: [] }
  const errors: string[] = []
  const columns: Record<string, number> = {}
  for (const name of ['field', 'value', 'source', 'note']) {
    const idx = table.headers.indexOf(name)
    columns[name] = idx
    if (idx < 0) errors.push(`## Run posture needs a ${name} column`)
  }
  const colIdx = (name: string): number => columns[name] ?? -1
  const rows: PostureRow[] = []
  for (const cells of table.data) {
    if (!cells.some(cell => cell !== '')) continue
    rows.push({
      field: cells[colIdx('field')] ?? '',
      value: cells[colIdx('value')] ?? '',
      source: cells[colIdx('source')] ?? '',
      note: cells[colIdx('note')] ?? '',
    })
  }
  const seen = new Set<string>()
  const requiredFields: readonly string[] = POSTURE_FIELDS
  const optionalFields: readonly string[] = POSTURE_OPTIONAL_FIELDS
  const sourcesList: readonly string[] = POSTURE_SOURCES
  for (const row of rows) {
    const label = row.field || '(no field)'
    if (!row.field) {
      errors.push('## Run posture has a row without a field')
      continue
    }
    if (seen.has(row.field)) errors.push(`## Run posture has a duplicate ${row.field} row`)
    seen.add(row.field)
    if (!requiredFields.includes(row.field) && !optionalFields.includes(row.field)) {
      errors.push(`## Run posture field "${row.field}" is not a known field`)
      continue
    }
    const allowedValues = POSTURE_VALUES[row.field]
    if (placeholder(row.value)) errors.push(`## Run posture ${label} has an empty or placeholder value`)
    else if (allowedValues && !allowedValues.includes(row.value)) {
      errors.push(`## Run posture ${label} value "${row.value}" is not one of ${allowedValues.join('|')}`)
    }
    if (!sourcesList.includes(row.source)) {
      errors.push(`## Run posture ${label} source must be ${POSTURE_SOURCES.join('|')}`)
    }
    if (row.source === 'derived' && placeholder(row.note)) {
      errors.push(`## Run posture ${label} is derived and needs a real note`)
    }
  }
  for (const field of POSTURE_FIELDS) {
    if (!seen.has(field)) errors.push(`## Run posture is missing the ${field} row`)
  }
  return { present: true, rows, errors }
}

/** Read the posture from a run's frame. Missing frame is not an error here. */
export function readPosture(runDir: string): ParsedPosture {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  if (!files.exists(file)) return { present: false, rows: [], errors: [] }
  return parsePosture(files.read(file))
}

/** Fail-closed result of reading the `evidence` posture row from `frame/GOAL.md`. */
export type EvidencePostureResult =
  | { readonly status: 'ok'; readonly evidence: string | null }
  | { readonly status: 'unreadable'; readonly error: string }

/**
 * Read the declared `evidence` posture from `frame/GOAL.md` fail-closed.
 * Absent `frame/GOAL.md`, absent `## Run posture`, or an unfilled scaffold
 * placeholder returns `{ status: 'ok', evidence: null }`; symlinks, directories,
 * read failures, grammar faults, missing/duplicate `evidence` rows, or invalid
 * enums return `{ status: 'unreadable', error }`.
 */
export function readEvidencePosture(runDir: string): EvidencePostureResult {
  try {
    assertContainedPath(runDir, 'frame/GOAL.md', { rejectSymlinks: true })
  } catch (error) {
    return { status: 'unreadable', error: `frame/GOAL.md unreadable: ${errorMessageOf(error)}` }
  }
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  let kind: ReturnType<typeof files.kind>
  try {
    kind = files.kind(file)
  } catch (error) {
    return { status: 'unreadable', error: `frame/GOAL.md unreadable: ${errorMessageOf(error)}` }
  }
  if (kind === 'missing') return { status: 'ok', evidence: null }
  if (kind !== 'file') {
    return { status: 'unreadable', error: `frame/GOAL.md is ${kind}, expected regular file` }
  }
  let text: string
  try {
    text = files.read(file)
  } catch (error) {
    return { status: 'unreadable', error: `frame/GOAL.md unreadable: ${errorMessageOf(error)}` }
  }
  const parsed = parsePosture(text)
  if (!parsed.present) return { status: 'ok', evidence: null }
  const fatalFault = parsed.errors.find(err => /^G\d+:|needs a value column/.test(err))
  if (fatalFault) return { status: 'unreadable', error: `frame/GOAL.md posture invalid: ${fatalFault}` }
  const evidenceRows = parsed.rows.filter(row => row.field === 'evidence')
  if (evidenceRows.length !== 1) {
    return {
      status: 'unreadable',
      error: `frame/GOAL.md posture must declare exactly one evidence row (found ${evidenceRows.length})`,
    }
  }
  const value = (evidenceRows[0]?.value ?? '').trim()
  if (/^<[^>]+>$/.test(value)) return { status: 'ok', evidence: null }
  const allowed = POSTURE_VALUES.evidence ?? []
  if (!allowed.includes(value)) {
    return {
      status: 'unreadable',
      error: `frame/GOAL.md posture evidence value "${value}" is not one of ${allowed.join('|')}`,
    }
  }
  return { status: 'ok', evidence: value }
}

/** One derived line for the compass; `none` when the table is absent or invalid. */
export function postureSummary(runDir: string): string {
  const posture = readPosture(runDir)
  if (!posture.present || posture.errors.length > 0) return 'none'
  const value = Object.fromEntries(posture.rows.map(row => [row.field, row.value]))
  return POSTURE_FIELDS.map(field => `${field}=${value[field] ?? ''}`).join(', ')
}

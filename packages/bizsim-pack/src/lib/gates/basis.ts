import path from 'node:path'
import { caseFiles, describeReadFailure, readJsonObject } from '../read.ts'
import { hasSection, hasSectionContent, sectionBody, sectionTable } from '../md.ts'
import { INELIGIBLE_BASIS_STATUSES, parseStrictNumeric } from '../calc.ts'
import { effectiveStateSchemaVersion } from '../state-core.ts'
import { isPlaceholderBlock, parseDocument, registerRows, type DocumentTable } from '../document.ts'
import { asText, isRecord } from '../value.ts'
import { readRunState, type GateCheckResult } from './read-state.ts'
import { gateData } from './gate-data.ts'

/** Required machine and Markdown columns for each `B-*` basis item. */
export const REQUIRED_COLUMNS = [
  'basis_id',
  'role',
  'source_ref',
  'value_kind',
  'materiality',
  'use_mode',
  'status',
  'route_or_revisit',
] as const

/** The two required sections a scaffolded BASIS.md must declare. */
export const BASIS_SECTIONS = ['Readiness Summary', 'Basis Items'] as const

const FRAME_ROLES = ['constraint', 'decision_preference']
export const STATUSES = ['usable', 'conditional', 'missing', 'conflicting', 'stale', 'excluded'] as const
const INELIGIBLE_STATUS_SET = new Set<string>(INELIGIBLE_BASIS_STATUSES)
export const V13_REQUIRED_COLUMNS = ['value', 'unit', 'time_scope'] as const

interface FrameIds {
  readonly FC: Set<string>
  readonly DP: Set<string>
  readonly found: boolean
}

function exactColumn(headers: readonly string[], name: string): number {
  return headers.indexOf(name)
}

/** The run's contract version; 0 for a legacy run or an unreadable state. */
function runVersion(runDir: string, errors: string[]): number {
  const result = readRunState(runDir)
  if (result.error !== undefined) {
    errors.push(result.error)
    return 0
  }
  return effectiveStateSchemaVersion(runDir, result.state) ?? 0
}

/** The `FC-*` and `DP-*` ids declared in frame/GOAL.md. */
function frameIds(runDir: string): FrameIds {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'frame/GOAL.md')
  const ids: FrameIds = { FC: new Set(), DP: new Set(), found: files.exists(file) }
  if (!ids.found) return ids
  const text = files.read(file)
  const groups: readonly [string, 'FC' | 'DP'][] = [['Fixed constraints', 'FC'], ['Decision preferences', 'DP']]
  for (const [heading, prefix] of groups) {
    const table = sectionTable(text, heading)
    if (!table) continue
    const idColumn = table.headers.indexOf('id')
    if (idColumn < 0) continue
    for (const row of table.data) {
      const id = (row[idColumn] ?? '').trim()
      if (new RegExp(`^${prefix}-\\d+$`).test(id)) ids[prefix].add(id)
    }
  }
  return ids
}

function checkFrameRef(errors: string[], label: string, role: unknown, ref: unknown, frame: FrameIds | null): void {
  const value = asText(ref).trim()
  const roleName = asText(role).trim()
  if (value === '') {
    if (FRAME_ROLES.includes(roleName)) errors.push(`${label} has no frame_ref for role ${roleName}`)
    return
  }
  // Spec: "Any non-empty frame_ref SHALL resolve; other roles SHALL leave it empty."
  if (roleName !== '' && !FRAME_ROLES.includes(roleName)) {
    errors.push(`${label} has a frame_ref for role ${roleName}, which must be empty`)
    return
  }
  const match = /^(FC|DP)-\d+$/.exec(value)
  if (!match?.[1]) {
    errors.push(`${label} frame_ref "${value}" is not an FC-* or DP-* id`)
    return
  }
  const bucket = match[1] === 'FC' ? frame?.FC : frame?.DP
  if (!bucket?.has(value)) errors.push(`${label} frame_ref "${value}" is not in frame/GOAL.md`)
}

/** The closed enums `role`, `materiality`, and `use_mode` declare. */
export const ROLES = ['bp_claim', 'bp_number', 'assumption', 'constraint', 'market_fact', 'operating_rule', 'decision_preference', 'evidence_gap', 'derived_metric'] as const
export const MATERIALITIES = ['decision_critical', 'scenario_material', 'supporting'] as const
export const USE_MODES = ['base', 'scenario', 'sensitivity', 'blocked'] as const

/**
 * A spelling variant is neither legal nor rule-triggering: `checkRoute` and
 * `checkFrameRef` match exact strings, so an unvalidated "Decision_Critical"
 * would silently disable the rule it was meant to trigger. Fail closed instead.
 */
function checkEnums(errors: string[], label: string, role: unknown, materiality: unknown, useMode: unknown): void {
  const fields: readonly [string, unknown, readonly string[]][] = [
    ['role', role, ROLES],
    ['materiality', materiality, MATERIALITIES],
    ['use_mode', useMode, USE_MODES],
  ]
  for (const [name, value, allowed] of fields) {
    const text = asText(value).trim()
    if (text !== '' && !allowed.includes(text)) errors.push(`${label} has unknown ${name} "${text}"`)
  }
}

/** The route rule shared by the Markdown row and the JSON item. */
function checkRoute(errors: string[], id: string, status: unknown, materiality: unknown, route: unknown): void {
  // Trim before matching: `checkEnums` trims too, so a padded value that passes
  // the enum must not then slip past the rule it names.
  const statusName = asText(status).trim()
  const materialityName = asText(materiality).trim()
  if (statusName && !(STATUSES as readonly string[]).includes(statusName)) errors.push(`${id} has unknown status "${statusName}"`)
  if (materialityName === 'decision_critical' && ['missing', 'conflicting'].includes(statusName)) {
    if (!/^(human_now|hard_stop)\b/i.test(asText(route).trim())) {
      errors.push(`${id} is decision_critical ${statusName} but its route is not human_now or hard_stop`)
    }
  }
}

/** v13+ status/use_mode compatibility rule shared across Markdown and JSON views. */
function checkStatusUseMode(errors: string[], id: string, status: unknown, useMode: unknown): void {
  const statusName = asText(status).trim()
  const useModeName = asText(useMode).trim()
  if (statusName === 'conditional' && useModeName === 'base') {
    errors.push(`${id} has status "conditional" and cannot use use_mode "base" (use scenario or sensitivity)`)
  }
  if (INELIGIBLE_STATUS_SET.has(statusName) && useModeName !== 'blocked') {
    errors.push(`${id} has status "${statusName}" and must use use_mode "blocked" (got "${useModeName}")`)
  }
}

/**
 * One ledger, two views: an id in both must declare the same values. On v13+,
 * `value` (numerically normalized when both sides parse as strict decimals),
 * `unit`, and `time_scope` are also enforced (`R-028` keeps v7–v12 exempt).
 */
function checkViewAgreement(
  errors: string[],
  table: DocumentTable | null,
  markdownRows: ReadonlyMap<string, readonly string[]>,
  jsonItems: ReadonlyMap<string, Record<string, unknown>>,
  v13: boolean,
): void {
  const DECLARED = v13
    ? ['role', 'source_ref', 'value_kind', 'value', 'unit', 'time_scope', 'materiality', 'use_mode', 'status', 'route_or_revisit', 'frame_ref']
    : ['role', 'source_ref', 'value_kind', 'materiality', 'use_mode', 'status', 'route_or_revisit', 'frame_ref']
  for (const [id, item] of jsonItems) {
    const row = markdownRows.get(id)
    if (!row || !table) continue
    for (const field of DECLARED) {
      const column = table.headers.indexOf(field)
      if (column < 0) continue
      // Authored cells may wrap a value in backticks, escape backslash/pipe runs (`\|`), or pad it; compare the value.
      const cellValue = (raw: unknown): string => asText(raw).replace(/`/g, '').replace(/\s+/g, ' ').trim()
      const left = cellValue(item[field])
      const right = cellValue(row[column]).replace(
        /(\\*)\|/g,
        (_m, slashes: string) => `${slashes.slice(0, Math.floor(slashes.length / 2))}|`,
      )
      if (field === 'value' && v13) {
        const leftNum = parseStrictNumeric(left)
        const rightNum = parseStrictNumeric(right)
        if (leftNum !== null && rightNum !== null) {
          if (leftNum !== rightNum) errors.push(`${id} basis.json value "${left}" != Basis Items "${right}"`)
          continue
        }
      }
      if (left !== right) errors.push(`${id} basis.json ${field} "${left}" != Basis Items "${right}"`)
    }
  }
}

/** The JSON view of the ledger: ids, items by id, and every per-item rule. */
function checkJsonView(
  runDir: string,
  errors: string[],
  frame: FrameIds | null,
  requireFrame: boolean,
  v13: boolean,
): { jsonIds: Set<string>; jsonItems: Map<string, Record<string, unknown>> } {
  const jsonIds = new Set<string>()
  const jsonItems = new Map<string, Record<string, unknown>>()
  const result = readJsonObject(runDir, 'basis/basis.json')
  if (!result.ok) {
    errors.push(result.status === 'absent' ? 'missing basis/basis.json' : `basis.json: ${describeReadFailure(result)}`)
    return { jsonIds, jsonItems }
  }
  const data = result.value
  if (!Array.isArray(data.items)) {
    errors.push('basis.json items must be an array')
    return { jsonIds, jsonItems }
  }
  if (data.items.length === 0) errors.push('basis.json items is empty')
  for (const [index, item] of data.items.entries()) {
    const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`
    if (!isRecord(item)) {
      errors.push(`${label} is not an object`)
      continue
    }
    if (typeof item.basis_id === 'string') jsonItems.set(item.basis_id, item)
    if (typeof item.basis_id !== 'string' || !/^B-\d+$/.test(item.basis_id)) {
      errors.push(`${label} has no B-* basis_id`)
    } else if (jsonIds.has(item.basis_id)) {
      errors.push(`${label} is duplicated`)
    } else {
      jsonIds.add(item.basis_id)
    }
    for (const key of REQUIRED_COLUMNS) {
      const val = item[key]
      if (typeof val !== 'string' || val.trim() === '') errors.push(`${label} has no ${key}`)
    }
    checkEnums(errors, label, item.role, item.materiality, item.use_mode)
    if (requireFrame) {
      if (typeof item.frame_ref !== 'string') errors.push(`${label} has no frame_ref`)
      else checkFrameRef(errors, label, item.role, item.frame_ref, frame)
    }
    checkRoute(errors, label, item.status, item.materiality, item.route_or_revisit)
    if (v13) checkStatusUseMode(errors, label, item.status, item.use_mode)
  }
  return { jsonIds, jsonItems }
}

function checkRequiredBasisColumns(
  table: DocumentTable,
  errors: string[],
  requireFrame: boolean,
  v13: boolean,
): { columns: Record<string, number>; frameColumn: number } {
  const columns: Record<string, number> = {}
  for (const name of REQUIRED_COLUMNS) {
    const col = exactColumn(table.headers, name)
    columns[name] = col
    if (col < 0) errors.push(`Basis Items needs a ${name} column`)
  }
  const frameColumn = requireFrame ? exactColumn(table.headers, 'frame_ref') : -1
  if (requireFrame && frameColumn < 0) errors.push('Basis Items needs a frame_ref column')
  if (v13) {
    for (const name of V13_REQUIRED_COLUMNS) {
      if (exactColumn(table.headers, name) < 0) errors.push(`Basis Items needs a ${name} column`)
    }
  }
  return { columns, frameColumn }
}

/** Validate `basis/BASIS.md` and `basis/basis.json` ledger completeness and parity. */
function checkBasisInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const version = runVersion(runDir, errors)
  const requireFrame = version >= 3
  const v13 = version >= 13
  const frame = requireFrame ? frameIds(runDir) : null
  if (frame && !frame.found) errors.push('missing frame/GOAL.md')

  const basis = path.join(runDir, 'basis/BASIS.md')
  if (!files.exists(basis)) {
    errors.push('missing basis/BASIS.md')
    return { ok: false, errors }
  }
  const text = files.read(basis)
  if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary')
  else if (!hasSectionContent(text, 'Readiness Summary') || isPlaceholderBlock(sectionBody(text, 'Readiness Summary'), { allowTable: true })) errors.push('## Readiness Summary has no readable rows')

  const markdownIds = new Set<string>()
  const markdownRows = new Map<string, string[]>()
  const table = sectionTable(text, 'Basis Items')
  if (!table) {
    errors.push('missing ## Basis Items table')
  } else {
    const { columns, frameColumn } = checkRequiredBasisColumns(table, errors, requireFrame, v13)
    const rows = table.data.filter(row => row.some(cell => cell !== ''))
    if (rows.length === 0) errors.push('no B-* row')
    const colOf = (row: readonly string[], name: string): string => {
      const idx = columns[name] ?? -1
      return idx >= 0 ? (row[idx] ?? '') : ''
    }
    for (const row of rows) {
      const rowId = colOf(row, 'basis_id')
      if (rowId && !markdownRows.has(rowId)) markdownRows.set(rowId, row)
      const id = rowId || '(no basis_id)'
      if (!/^B-\d+$/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`)
      else if (markdownIds.has(id)) errors.push(`Basis row "${id}" is duplicated`)
      else markdownIds.add(id)
      for (const name of REQUIRED_COLUMNS) {
        const idx = columns[name] ?? -1
        if (idx >= 0 && !(row[idx] ?? '').trim()) errors.push(`${id} has no ${name}`)
      }
      checkEnums(errors, id, colOf(row, 'role'), colOf(row, 'materiality'), colOf(row, 'use_mode'))
      if (requireFrame) {
        checkFrameRef(errors, id, colOf(row, 'role'), frameColumn >= 0 ? (row[frameColumn] ?? '') : '', frame)
      }
      checkRoute(errors, id, colOf(row, 'status'), colOf(row, 'materiality'), colOf(row, 'route_or_revisit'))
      if (v13) checkStatusUseMode(errors, id, colOf(row, 'status'), colOf(row, 'use_mode'))
    }
  }

  // A conflict register may be a second human table; the id must still be a
  // full basis.json item, so cross-check against header-resolved Basis Items ids
  // plus every other table row carrying a B-* id.
  const allMarkdownIds = new Set(markdownIds)
  for (const cells of registerRows(parseDocument(text), /^B-\d+$/)) {
    if (cells[0]) allMarkdownIds.add(cells[0])
  }

  const { jsonIds, jsonItems } = checkJsonView(runDir, errors, frame, requireFrame, v13)

  if ((allMarkdownIds.size > 0 || table) && jsonIds.size > 0) {
    for (const id of allMarkdownIds) if (!jsonIds.has(id)) errors.push(`${id} is missing from basis.json`)
    for (const id of jsonIds) if (!allMarkdownIds.has(id)) errors.push(`${id} is missing from the Markdown tables`)
  }
  checkViewAgreement(errors, table, markdownRows, jsonItems, v13)
  return { ok: errors.length === 0, errors }
}

export function checkBasis(runDir: string): GateCheckResult {
  return gateData(() => checkBasisInner(runDir))
}

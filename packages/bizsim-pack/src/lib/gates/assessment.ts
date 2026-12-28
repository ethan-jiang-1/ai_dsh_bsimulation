import path from 'node:path'
import { gateData } from './gate-data.ts'
import { decisionRows } from '../decisions.ts'
import { caseFiles, readJsonObject } from '../read.ts'
import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.ts'
import { isPlaceholderBlock } from '../document.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import { assertStructuralClean, isPlaceholderText, parseDocument, type DocumentTable } from '../document.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

const STATUSES = ['draft', 'accepted', 'revised', 'rejected'] as const
const SETTLED = ['accepted', 'revised'] as const

/** Parse the D-* decision register table with its column headers intact. */
function decisionRegisterTable(text: string): DocumentTable | null {
  const doc = parseDocument(text)
  assertStructuralClean(doc)
  const tables = [
    ...doc.documentTables,
    ...doc.sections.flatMap(section => section.tables),
  ]
  return tables.find(table => table.headers.some(h => h.trim().toLowerCase() === 'd-id'))
    ?? tables[0]
    ?? null
}

function registerColumn(headers: readonly string[], ...names: string[]): number {
  for (const name of names) {
    const idx = headers.indexOf(name)
    if (idx >= 0) return idx
  }
  return -1
}

function sourceLedger(runDir: string, errors: string[]): Map<string, Record<string, unknown>> | null {
  const result = readJsonObject(runDir, 'basis/sources.json')
  if (!result.ok) {
    if (result.status !== 'absent') {
      errors.push(`basis/sources.json: ${result.error.message || result.status}`)
    }
    return null
  }
  const sources = result.value.sources
  if (sources !== undefined && !Array.isArray(sources)) {
    errors.push('basis/sources.json sources must be an array')
    return null
  }
  const map = new Map<string, Record<string, unknown>>()
  if (Array.isArray(sources)) {
    for (const source of sources) {
      if (isRecord(source) && typeof source.source_id === 'string') {
        map.set(source.source_id, source)
      }
    }
  }
  return map
}

function validateSettlementCells(
  label: string,
  namedValues: readonly [string, string][],
  errors: string[],
): void {
  for (const [name, value] of namedValues) {
    if (!value.trim()) errors.push(`${label} has no ${name}`)
    else if (name !== 'status' && name !== 'reviewer' && isPlaceholderText(value)) {
      errors.push(`${label} ${name} is a placeholder`)
    }
  }
}

function checkSettlement(runDir: string, table: DocumentTable | null, errors: string[]): void {
  const files = caseFiles(runDir)
  const headers = (table?.headers ?? []).map(h => h.trim().toLowerCase())
  const cols = {
    id: registerColumn(headers, 'd-id'),
    claim: registerColumn(headers, 'claim / judgment', 'claim'),
    basis: registerColumn(headers, 'basis_refs'),
    evidence: registerColumn(headers, 'evidence_refs'),
    confidence: registerColumn(headers, 'confidence'),
    impact: registerColumn(headers, 'impact'),
    status: registerColumn(headers, 'status'),
    reviewer: registerColumn(headers, 'reviewer'),
    planEffect: registerColumn(headers, 'plan_effect'),
  }
  let missingCols = false
  const requiredCols: readonly [string, number][] = [
    ['d-id', cols.id], ['claim / judgment', cols.claim], ['basis_refs', cols.basis],
    ['evidence_refs', cols.evidence], ['confidence', cols.confidence], ['impact', cols.impact],
    ['status', cols.status], ['reviewer', cols.reviewer], ['plan_effect', cols.planEffect],
  ]
  for (const [key, idx] of requiredCols) {
    if (idx < 0) {
      errors.push(`assessment/DECISIONS.md needs a ${key} column`)
      missingCols = true
    }
  }
  if (missingCols) return

  const rows = (table?.data ?? [])
    .map(cells => cells.map(cell => cell.trim()))
    .filter(cells => /^D-\d+$/.test(cells[cols.id] ?? ''))
  if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row')

  // One id, one row: the settlement map would otherwise silently keep the last.
  const seen = new Set<string>()
  for (const cells of rows) {
    const id = cells[cols.id] ?? ''
    if (seen.has(id)) errors.push(`${id} appears more than once in assessment/DECISIONS.md`)
    else seen.add(id)
  }
  const sources = sourceLedger(runDir, errors)
  const ledger = decisionRows(runDir)
  const known = new Map(rows.map(cells => [cells[cols.id] ?? '', cells]))
  for (const cells of rows) {
    const id = cells[cols.id] ?? ''
    const claim = cells[cols.claim] ?? ''
    const basis = cells[cols.basis] ?? ''
    const evidence = cells[cols.evidence] ?? ''
    const confidence = cells[cols.confidence] ?? ''
    const impact = cells[cols.impact] ?? ''
    const status = cells[cols.status] ?? ''
    const reviewer = cells[cols.reviewer] ?? ''
    const planEffect = cells[cols.planEffect] ?? ''
    const label = id || '(no D-ID)'
    const namedValues: readonly [string, string][] = [
      ['claim', claim], ['basis_refs', basis], ['evidence_refs', evidence],
      ['confidence', confidence], ['impact', impact], ['status', status],
      ['reviewer', reviewer], ['plan_effect', planEffect],
    ]
    validateSettlementCells(label, namedValues, errors)
    if (!(STATUSES as readonly string[]).includes(status)) {
      errors.push(`${label} has unknown status "${status}"`)
      continue
    }
    if (!(SETTLED as readonly string[]).includes(status)) continue
    const reviewerText = reviewer.trim()
    if (!/^human:\s*\S+/.test(reviewerText) && !/^DEC-\d+$/.test(reviewerText)) {
      errors.push(`${label} is ${status} but its reviewer is not DEC-* or human:<name>`)
    } else if (/^DEC-\d+$/.test(reviewerText)) {
      const reviewerRow = ledger.find(row => row.id === reviewerText)
      if (!reviewerRow) {
        errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`)
      } else if (reviewerRow.status !== 'confirmed') {
        errors.push(`${label} reviewer ${reviewerText} is not confirmed (status: ${reviewerRow.status})`)
      } else if (reviewerRow.option === 'stop') {
        errors.push(`${label} reviewer ${reviewerText} cannot be a stop decision`)
      }
    }
    const refs = [...evidence.matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0])
    if (refs.length === 0) {
      errors.push(`${label} is ${status} without an SRC-* evidence ref`)
      continue
    }
    for (const ref of refs) {
      const source = sources?.get(ref)
      if (!source) errors.push(`${label} evidence ${ref} is not in basis/sources.json`)
      else if (source.readiness !== 'evidence_ready') {
        errors.push(`${label} evidence ${ref} is ${asText(source.readiness)}, not evidence_ready`)
      }
    }
  }

  const conclusion = sectionBody(files.read(path.join(runDir, 'assessment/ASSESSMENT.md')), 'Core conclusion')
  if (conclusion) {
    for (const ref of [...new Set([...conclusion.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0]))]) {
      const cells = known.get(ref)
      const status = cells?.[cols.status] ?? ''
      if (!cells) errors.push(`Core conclusion cites ${ref}, which is not in assessment/DECISIONS.md`)
      else if (!(SETTLED as readonly string[]).includes(status)) {
        errors.push(`Core conclusion cites ${ref} with status ${status}, not accepted/revised`)
      }
    }
  }
}

/** Validate `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` settlement. */
export function checkAssessment(runDir: string): GateCheckResult {
  return gateData(() => checkAssessmentInner(runDir))
}

function checkAssessmentInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  if (!files.exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] }
  const text = files.read(assessment)
  if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion')
  else if (!hasSectionContent(text, 'Core conclusion') || isPlaceholderBlock(sectionBody(text, 'Core conclusion'))) errors.push('## Core conclusion is empty or a placeholder')
  if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed')
  else if (!hasSectionContent(text, 'Human decisions needed') || isPlaceholderBlock(sectionBody(text, 'Human decisions needed'))) errors.push('## Human decisions needed is empty or a placeholder')

  let state: RunState | null = null
  try {
    state = readState(runDir)
  } catch (error) {
    errors.push(`state: ${errorMessageOf(error)}`)
  }
  const version = state === null ? 0 : (effectiveStateSchemaVersion(runDir, state) ?? 0)
  if (state && version >= 4 && state.basis_digest) {
    const iteration = headerValue(text, 'source_iteration')
    const digest = headerValue(text, 'source_basis_digest')
    if (iteration !== String(state.iteration)) {
      errors.push(`ASSESSMENT source_iteration ${iteration ?? 'missing'} does not match state ${state.iteration}`)
    }
    if (digest !== state.basis_digest) {
      errors.push(`ASSESSMENT source_basis_digest ${digest ?? 'missing'} does not match state ${state.basis_digest}`)
    }
  }

  const decisions = path.join(runDir, 'assessment/DECISIONS.md')
  if (!files.exists(decisions)) {
    errors.push('missing assessment/DECISIONS.md')
  } else {
    const table = decisionRegisterTable(files.read(decisions))
    if (version >= 5) {
      checkSettlement(runDir, table, errors)
    } else {
      const headers = (table?.headers ?? []).map(h => h.trim().toLowerCase())
      const idCol = Math.max(0, registerColumn(headers, 'd-id'))
      const claimCol = Math.max(1, registerColumn(headers, 'claim / judgment', 'claim'))
      const rows = (table?.data ?? [])
        .map(cells => cells.map(cell => cell.trim()))
        .filter(cells => /^D-\d+$/.test(cells[idCol] ?? ''))
      if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row')
      for (const row of rows) {
        const id = row[idCol] || '(no id)'
        if (!row[claimCol]) errors.push(`${id} has no claim`)
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

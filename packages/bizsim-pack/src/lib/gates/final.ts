import path from 'node:path'
import { decisionRows, hasDecisionTypeAt, latestDecision } from '../decisions.ts'
import { FINAL_OUTCOME_BY_DISPOSITION, candidateDispositionProblem } from '../decisions.ts'
import { caseFiles, finalFile, isArtifactReadError, readJsonObject, type CaseFilesHandle } from '../read.ts'
import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.ts'
import { RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import { briefDigest, readBrief, readRegion, regionDigest, renderBriefText, type DecisionBrief, type ParsedBriefRecord } from '../brief.ts'
import { BRIEF_SCHEMA, adoptionGuardsRejection, hasActiveAdoptDisposition } from '../brief-core.ts'
import { GrammarError, isPlaceholderBlock, isPlaceholderText, parseDocument, registerColumn, registerTable, unfencedText } from '../document.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

/** Required sections of a legacy (pre-v9) FINAL deliverable. */
export const FINAL_SECTIONS = [
  'One-minute summary',
  'Decision question',
  'BP basis and fragile assumptions',
  'Scenario table',
  'Key judgments',
  'Expert panel',
  'Red team',
  'Risks and triggers',
  '90-day actions',
  'Evidence map',
  'Human decision record',
  'Open gaps',
] as const

/** v9 replaces the one-minute summary with the rendered decision brief. */
export const V9_FINAL_SECTIONS = FINAL_SECTIONS.map(section => (section === 'One-minute summary' ? 'Decision brief' : section))

const OUTCOME = FINAL_OUTCOME_BY_DISPOSITION

const SETTLED = ['accepted', 'revised']

const EVIDENCE_REFERENCE = /B-\d+|D-\d+|DEC-\d+|`[^`]+`|[^\s`|,;:()[\]{}<>"'、，；：（）【】《》“”‘’]+\.(?:md|json|ya?ml|csv)/u

function decisionExists(runDir: string, id: string): boolean {
  return decisionRows(runDir).some(row => row.id === id)
}

/** D-ID status from the v5 assessment register; empty for a legacy row set. */
function didStatuses(runDir: string): Map<string, string> {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  if (!files.exists(file)) return new Map()
  const doc = parseDocument(files.read(file))
  // The register is parsed by header everywhere else; a fixed cell index only
  // works for the canonical column order, so a legal reorder made a rejected
  // judgment read as settled (BUG-757).
  const table = registerTable(doc)
  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
  const named = registerColumn(headers, 'status')
  // A table without a `status` header keeps the historical cell, so a legacy
  // register row set does not silently lose its settlement check.
  const statusIndex = named >= 0 ? named : 6
  const idNamed = registerColumn(headers, 'd-id')
  const idIndex = idNamed >= 0 ? idNamed : 0
  const statuses = new Map<string, string>()
  for (const row of table?.data ?? []) {
    const cells = row.map(cell => cell.trim())
    const id = cells[idIndex]
    const status = cells[statusIndex]
    if (id !== undefined && /^D-\d+$/.test(id) && status !== undefined && status !== '') statuses.set(id, status)
  }
  return statuses
}

/** Duplicate D-IDs in the v5 assessment register, resolved by its header column. */
function duplicateDidErrors(runDir: string): string[] {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  if (!files.exists(file)) return []
  const doc = parseDocument(files.read(file))
  const table = registerTable(doc)
  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
  const idIndex = Math.max(0, registerColumn(headers, 'd-id'))
  const ids = new Set<string>()
  const errors: string[] = []
  for (const row of table?.data ?? []) {
    const id = (row[idIndex] ?? '').trim()
    if (!id || !/^D-\d+$/.test(id)) continue
    if (ids.has(id)) errors.push(`assessment/DECISIONS.md lists ${id} more than once`)
    else ids.add(id)
  }
  return errors
}

function checkDids(refs: readonly string[], statuses: ReadonlyMap<string, string>, errors: string[], where: string): void {
  for (const ref of refs) {
    const status = statuses.get(ref)
    if (!status) errors.push(`${where} cites ${ref}, which is not a settled D-ID in assessment/DECISIONS.md`)
    else if (!SETTLED.includes(status)) errors.push(`${where} cites ${ref} with status ${status}, not accepted/revised`)
  }
}

function basisIds(runDir: string): Set<string> {
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (res.status === 'escaped') throw res.error
  if (!res.ok) return new Set()
  const items = Array.isArray(res.value.items) ? res.value.items : []
  const ids = new Set<string>()
  for (const item of items) {
    if (isRecord(item) && typeof item.basis_id === 'string' && item.basis_id !== '') ids.add(item.basis_id)
  }
  return ids
}

function sourceIds(runDir: string): Set<string> {
  const res = readJsonObject(runDir, 'basis/sources.json')
  if (res.status === 'escaped') throw res.error
  if (!res.ok) return new Set()
  const sources = Array.isArray(res.value.sources) ? res.value.sources : []
  const ids = new Set<string>()
  for (const source of sources) {
    if (isRecord(source) && typeof source.source_id === 'string' && source.source_id !== '') ids.add(source.source_id)
  }
  return ids
}

const EVIDENCE_EXT = /\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)$/i
const EVIDENCE_PATH_EXT = /\.[A-Za-z][A-Za-z0-9]{0,7}$/
const EVIDENCE_DELIMS = /[\s`|,;:!?()[\]{}<>"'、，；：。！？（）【】《》“”‘’]+/u
const EVIDENCE_URL = /https?:\/\/[^\s,;:()[\]{}<>"'、，；：（）【】《》“”‘’]+/gu

function extractEvidenceFiles(cell: unknown): string[] {
  const cleaned = asText(cell).replace(EVIDENCE_URL, ' ')
  const files = new Set<string>()
  for (const raw of cleaned.split(EVIDENCE_DELIMS)) {
    const token = raw.replace(/\.+$/g, '')
    if (!token) continue
    // Any case-relative path is a named evidence file, whatever its extension:
    // a fixed suffix allowlist let a missing .pdf/.xlsx/.html token pass (BUG-918).
    if (!EVIDENCE_EXT.test(token) && !(token.includes('/') && EVIDENCE_PATH_EXT.test(token))) continue
    // Separate CJK prose directly glued before an ASCII relative path (e.g. "见basis/BASIS.md").
    const cjkPrefixAsciiPath = /^[\u3400-\u9fff\uf900-\ufaff]+([A-Za-z0-9_.-]+\/[^\s]+)$/.exec(token)
    files.add(cjkPrefixAsciiPath?.[1] ? cjkPrefixAsciiPath[1] : token)
  }
  return [...files]
}

/** Every B-*, SRC-*, DEC-*, and named evidence file in a FINAL text resolves in the case. */
function referenceErrors(runDir: string, text: string): string[] {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const basis = basisIds(runDir)
  const sources = sourceIds(runDir)
  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])B-\d+/g)].map(match => match[0]))) {
    if (!basis.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/basis.json`)
  }
  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0]))) {
    if (!sources.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/sources.json`)
  }
  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])DEC-\d+/g)].map(match => match[0]))) {
    if (!decisionExists(runDir, ref)) errors.push(`FINAL cites ${ref}, which is not in decisions/DECISIONS.md`)
  }
  for (const file of extractEvidenceFiles(text)) {
    // `path.join(runDir, '/etc/hosts.md')` re-anchors the absolute fragment under
    // the case, so a same-named decoy passed while a real absolute path was
    // reported missing. The record is case-relative (BUG-761).
    if (path.isAbsolute(file)) {
      errors.push(`FINAL names evidence ${file}, which is not case-relative`)
      continue
    }
    const evidencePath = path.join(runDir, file)
    if (!files.exists(evidencePath)) {
      errors.push(`FINAL names evidence ${file}, which does not exist in the case`)
    } else if (files.kind(evidencePath) !== 'file') {
      errors.push(`FINAL names evidence ${file}, which is not a regular file`)
    }
  }
  return errors
}

function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, errors: string[]): void {
  const table = sectionTable(text, 'Evidence map')
  if (!table) {
    errors.push('FINAL Evidence map needs a source-map table (claim | basis | judgment | decision | evidence)')
    return
  }
  const columns = ['claim', 'basis', 'judgment', 'decision', 'evidence'].map(name => table.headers.indexOf(name))
  if (columns.some(index => index < 0)) {
    errors.push('FINAL Evidence map needs claim, basis, judgment, decision, and evidence columns')
    return
  }
  const rows = table.data.filter(cells => cells.some(cell => cell !== ''))
  if (rows.length === 0) {
    errors.push('FINAL Evidence map has no source-map row')
    return
  }
  const c0 = columns[0] ?? -1
  for (const cells of rows) {
    const claim = cells[c0] ?? ''
    if (!claim) errors.push('FINAL Evidence map row has no claim')
    else if (isPlaceholderText(claim)) errors.push(`FINAL Evidence map row claim "${claim}" is a placeholder`)
    if (cells.slice(1).every(cell => isPlaceholderText(cell))) {
      errors.push(`FINAL Evidence map row "${claim || '?'}" names no basis, judgment, decision, or evidence`)
    }
    const dids = [...new Set(cells.flatMap(cell => [...cell.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0])))]
    checkDids(dids, statuses, errors, `FINAL source map ${claim || '?'}`)
  }
}

/** Evidence-map claim cells that are placeholders; shared by the final and brief gates. */
export function evidenceMapPlaceholderClaims(text: string): string[] {
  const table = sectionTable(text, 'Evidence map')
  if (!table) return []
  const claimIndex = table.headers.indexOf('claim')
  if (claimIndex < 0) return []
  return table.data
    .map(cells => (cells[claimIndex] ?? '').trim())
    .filter(claim => claim !== '' && isPlaceholderText(claim))
}

type ReadFinalResult =
  | { readonly error: string; readonly text?: undefined }
  | { readonly error?: undefined; readonly text: string }

/**
 * The one FINAL predicate, applied: a symlinked segment or a non-regular file
 * is not a deliverable, so the gate answers exactly like the route and the page.
 */
function readFinal(runDir: string, files: CaseFilesHandle): ReadFinalResult {
  const final = finalFile(runDir)
  if (!final.exists) return { error: 'missing deliverables/FINAL.md' }
  if (!final.isFile) return { error: 'deliverables/FINAL.md is not a regular file inside the case' }
  return { text: files.read(final.path) }
}

function checkFinalOutcome(
  text: string,
  disposition: { readonly option: string } | null,
  errors: string[],
): void {
  if (!disposition) return
  const expected = OUTCOME[disposition.option]
  if (!expected) {
    errors.push(`FINAL cannot derive an outcome: the H2 option "${disposition.option}" is not adopt|revise|alternative|reject`)
    return
  }
  const outcome = topHeaderValue(text, 'outcome_kind')
  if (!outcome) errors.push(`FINAL needs - outcome_kind: ${expected}`)
  else if (outcome !== expected) errors.push(`FINAL outcome_kind ${outcome} does not match the disposition ${disposition.option} (${expected})`)
}

function checkFinalSections(text: string, sections: readonly string[], errors: string[]): void {
  for (const section of sections) {
    // Evidence map has its own empty-table check; Open gaps has its own disclosure check.
    if (section === 'Evidence map' || section === 'Open gaps') continue
    const body = sectionBody(text, section)
    if (body === null) errors.push(`FINAL missing section: ${section}`)
    else if (!hasSectionContent(text, section) || isPlaceholderText(body) || isPlaceholderBlock(body, { allowTable: true })) {
      errors.push(`FINAL section is empty: ${section}`)
    }
  }
}

function checkFinalInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const final = readFinal(runDir, files)
  if (final.error !== undefined) return { ok: false, errors: [final.error] }
  const { text } = final

  let state: RunState | null = null
  try {
    state = readState(runDir)
  } catch (error) {
    errors.push(`state: ${errorMessageOf(error)}`)
  }
  const version = state === null ? 0 : (effectiveStateSchemaVersion(runDir, state) ?? 0)
  const v9 = version >= 9
  if (state && hasActiveAdoptDisposition(runDir)) {
    const guardRejection = adoptionGuardsRejection(runDir, state)
    if (guardRejection) errors.push(guardRejection)
  }
  const sections = v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS
  checkFinalSections(text, sections, errors)
  const unfenced = unfencedText(parseDocument(text))
  if (/\b(TBD|TODO)\b/i.test(unfenced)) errors.push('FINAL contains TBD/TODO')

  if (v9) {
    // A gate returns data: a malformed FINAL is an error row, never a raw throw.
    // `regionDigest` parses the region body, so it must sit inside the same try
    // as `readRegion`; a G11 body is exactly the BUG-251 class.
    let region: ReturnType<typeof readRegion> = null
    let actual: string | null = null
    let threw = false
    try {
      region = readRegion(text)
      if (region) actual = regionDigest(text)
    } catch (error) {
      threw = true
      errors.push(`FINAL: ${errorMessageOf(error)}`)
    }
    if (region) {
      let brief: DecisionBrief | null = null
      let raw: ParsedBriefRecord | null = null
      try { ({ brief, raw } = readBrief(runDir)) } catch { brief = null; raw = null }
      if (!brief || !raw) {
        errors.push('FINAL brief digest cannot be checked: assessment/DECISION.json is missing or invalid')
      } else if (!threw) {
        if (raw.schema !== BRIEF_SCHEMA) {
          errors.push(`FINAL brief schema must be ${BRIEF_SCHEMA} (got ${asText(raw.schema, 'missing')})`)
        }
        const expectedDigest = briefDigest(runDir, raw)
        if (actual !== expectedDigest) {
          errors.push('FINAL brief digest does not match the authored brief (re-render with bsim brief --write)')
        }
        if (version >= RUN_SCHEMA_VERSION) {
          const expectedBody = readRegion(renderBriefText(brief, expectedDigest))?.body ?? null
          if (expectedBody !== null && region.body !== expectedBody) {
            errors.push('FINAL brief region does not match the authored brief (re-render with bsim brief --write)')
          }
        }
      }
    } else if (!threw) {
      errors.push('FINAL has no marked decision-brief region')
    }
  }

  const v5 = version >= 5
  const statuses = v5 ? didStatuses(runDir) : new Map<string, string>()
  if (v5) errors.push(...duplicateDidErrors(runDir))
  const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
  errors.push(...dispositionPresenceErrors(runDir))

  if (v5) {
    checkFinalOutcome(text, disposition, errors)

    const keyJudgments = sectionBody(text, 'Key judgments')
    if (keyJudgments !== null) {
      const refs = [...new Set([...keyJudgments.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0]))]
      checkDids(refs, statuses, errors, 'FINAL Key judgments')
    }
    checkSourceMap(text, statuses, errors)
    errors.push(...referenceErrors(runDir, unfenced))
  } else {
    const evidenceMap = sectionBody(text, 'Evidence map')
    if (evidenceMap === null) {
      errors.push('FINAL missing section: Evidence map')
    } else if (!evidenceMap.split('\n').some(line => line.trim() && EVIDENCE_REFERENCE.test(line))) {
      errors.push('FINAL Evidence map is empty; cite a B-*, a D-*, or a named file')
    }
  }

  const human = sectionBody(text, 'Human decision record')
  if (human !== null) {
    const ids = [...new Set([...human.matchAll(/(?<![A-Za-z0-9_])DEC-\d+/g)].map(match => match[0]))]
    if (ids.length === 0) errors.push('FINAL Human decision record has no DEC-* reference')
    for (const id of ids) {
      if (!decisionExists(runDir, id)) errors.push(`FINAL Human decision record cites ${id}, which is not in decisions/DECISIONS.md`)
    }
    if (disposition && !ids.includes(disposition.id)) {
      errors.push(`FINAL Human decision record must cite the H2 decision (${disposition.id})`)
    }
  }
  const openGaps = sectionBody(text, 'Open gaps')
  if (openGaps === null) errors.push('FINAL missing section: Open gaps')
  else if (!hasSectionContent(text, 'Open gaps') || isPlaceholderBlock(openGaps)) {
    errors.push('FINAL Open gaps is empty; disclose a gap or write "none"')
  }
  return { ok: errors.length === 0, errors }
}

/** One owner for "an in-force H2 exists": the route problem wins over the generic missing row. */
function dispositionPresenceErrors(runDir: string): string[] {
  const problem = candidateDispositionProblem(runDir)
  if (problem) return [problem]
  if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
    return ['decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated']
  }
  return []
}

/** Validate `deliverables/FINAL.md` structure, brief digest binding, evidence map, and H2 record. */
export function checkFinal(runDir: string): GateCheckResult {
  // CHARTER §3: a gate returns data. A malformed FINAL (G4/G11/G21) anywhere in
  // the document — a section body or the brief region — is one error row naming
  // the rule, never an exception out of the gate.
  try {
    return checkFinalInner(runDir)
  } catch (error) {
    if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
    if (isArtifactReadError(error)) return { ok: false, errors: [errorMessageOf(error)] }
    throw error
  }
}

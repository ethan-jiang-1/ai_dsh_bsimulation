import path from 'node:path'
import { findSection, parseDocument, splitRow, tableOf } from './document.ts'
import { readState, sha256 } from './state-core.ts'
import {
  caseFiles,
  describeArtifactProblem,
  describeReadFailure,
  parseJsonObject,
  readJsonObject,
  readTextResult,
} from './read.ts'
import { stableStringify } from '../shared/contracts.ts'
import { isRecord } from './value.ts'

/** A malformed or unreadable Basis digest input is gate data, not a crash. */
function digestDataError(message: string): Error {
  return Object.assign(new Error(message), { code: 'EINVAL', syscall: 'read' })
}

/** The digest of one candidate PLAN, used by PEV-C binding. */
export function planDigest(runDir: string, candidateId: string): string {
  const file = path.join(runDir, 'candidates', candidateId, 'PLAN.md')
  return sha256(caseFiles(runDir).read(file))
}

/** The ledger identity for the digest: readiness/review are review state, not material identity. */
function canonicalLedger(text: string, version: number): string {
  const parsed = parseJsonObject(text, 'basis/sources.json')
  if (!parsed.ok) throw digestDataError(parsed.error.message)
  const data = parsed.value
  if (data.sources !== undefined && !Array.isArray(data.sources)) {
    throw digestDataError('basis/sources.json sources must be an array')
  }
  const rawSources = Array.isArray(data.sources) ? data.sources : []
  const sources = rawSources.map((source) => {
    if (!isRecord(source)) {
      throw digestDataError('basis/sources.json source entry must be a JSON object')
    }
    const identity = { ...source }
    delete identity.readiness
    delete identity.reviewed_by
    return identity
  })
  const payload = { schema: data.schema, sources }
  return version >= 3 ? stableStringify(payload) : JSON.stringify(payload)
}

/**
 * Blank the readiness cell in the human Sources table for the same reason.
 * Version 1 is the historical positional rule (8+ cells, index 5); version 2
 * locates the `readiness` column by header name through the artifact grammar.
 */
function canonicalBasisText(text: string, version = 1): string {
  const doc = parseDocument(text)
  const table = tableOf(findSection(doc, 'Sources'))
  if (!table) return text
  const lines = [...doc.lines]
  const readinessIndex = version >= 2 ? table.headers.indexOf('readiness') : -1
  const sourceIdIndex = version >= 2 ? table.headers.indexOf('source_id') : 0
  for (let i = table.startLine + 2; i < table.endLine; i += 1) {
    const line = lines[i]
    if (line === undefined) continue
    const cells = splitRow(line)
    const rawId = sourceIdIndex >= 0 ? (cells[sourceIdIndex] ?? '').trim() : ''
    const id = rawId.replaceAll('`', '').trim()
    if (version >= 2 && readinessIndex >= 0 && /^SRC-\d+$/.test(id)) {
      cells[readinessIndex] = '<readiness>'
      lines[i] = `| ${cells.join(' | ')} |`
    } else if (version < 2 && /^SRC-\d+$/.test(id) && cells.length >= 8) {
      cells[5] = '<readiness>'
      lines[i] = `| ${cells.join(' | ')} |`
    }
  }
  return lines.join('\n')
}

/** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
export function basisDigest(runDir: string): string {
  let version = 1
  const stateRes = readJsonObject(runDir, 'state.json')
  if (stateRes.status !== 'absent') {
    if (!stateRes.ok) {
      throw digestDataError(describeReadFailure(stateRes))
    }
    version = readState(runDir).basis_digest_version ?? 1
  }
  const files = caseFiles(runDir)
  const basisRes = readTextResult(runDir, 'basis/BASIS.md')
  if (!basisRes.ok) {
    throw digestDataError(basisRes.status === 'absent'
      ? 'basis/BASIS.md is missing; this run has not reached the basis phase'
      : describeArtifactProblem('basis/BASIS.md', basisRes))
  }
  const jsonRes = readTextResult(runDir, 'basis/basis.json')
  if (!jsonRes.ok) {
    throw digestDataError(jsonRes.status === 'absent'
      ? 'basis/basis.json is missing; this run has not reached the basis phase'
      : describeArtifactProblem('basis/basis.json', jsonRes))
  }
  const text = canonicalBasisText(basisRes.value, version)
  const json = jsonRes.value
  const sources = path.join(runDir, 'basis/sources.json')
  const ledger = files.exists(sources) ? canonicalLedger(files.read(sources), version) : ''
  return sha256(`${text}\n${json}\n${ledger}\n`)
}

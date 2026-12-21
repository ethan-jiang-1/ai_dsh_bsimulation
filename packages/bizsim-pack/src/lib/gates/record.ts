import path from 'node:path'
import { caseFiles } from '../read.ts'
import { sectionTable } from '../md.ts'
import { readRunState, type GateCheckResult } from './read-state.ts'
import { gateData } from './gate-data.ts'

const FIELDS = [
  'run_id',
  'run_schema_version',
  'created_with',
  'created_at',
  'run_type',
  'bp_sha256',
] as const

const PACK_FIELDS = ['agent_pack_name', 'agent_pack_version', 'agent_pack_digest'] as const

/** The version `RUN_RECORD.md` declares, or null when the record has none. */
export function declaredRecordVersion(runDir: string): number | null {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'RUN_RECORD.md')
  if (!files.exists(file)) return null
  const table = sectionTable(files.read(file), 'Identity')
  const row = table?.data.find(cells => cells[0] === 'run_schema_version')
  const version = Number(row?.[1])
  return Number.isInteger(version) ? version : null
}

/**
 * Cross-check the write-once identity record against the mutable state.
 *
 * A legacy run (no `run_schema_version`) has no record contract and reports
 * `legacy`, not PASS; the caller must not count it as a satisfied gate.
 */
function checkRecordInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const res = readRunState(runDir)
  if (res.error !== undefined) return { ok: false, errors: [res.error] }
  const { state } = res
  if (!Number.isInteger(state.run_schema_version)) {
    // A version-less state is legacy only when the run's own record says nothing:
    // deleting the field from a v11 state must not skip the record contract.
    const declared = declaredRecordVersion(runDir)
    if (declared !== null) {
      return { ok: false, errors: [`state.json lost run_schema_version; RUN_RECORD.md declares ${declared}`], legacy: false }
    }
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' }
  }
  const file = path.join(runDir, 'RUN_RECORD.md')
  if (!files.exists(file)) return { ok: false, errors: ['missing RUN_RECORD.md'] }
  const table = sectionTable(files.read(file), 'Identity')
  if (!table) return { ok: false, errors: ['RUN_RECORD.md missing ## Identity table'] }

  // A duplicated identity field hides a divergence from the reader: fail it
  // instead of letting a Map keep the last row.
  const data = new Map<string, string>()
  for (const row of table.data) {
    const key = row[0] ?? ''
    if (data.has(key)) continue
    data.set(key, row[1] ?? '')
  }
  const duplicates = table.data
    .map(row => row[0] ?? '')
    .filter((key, index, all) => key !== '' && all.indexOf(key) !== index)
  const expected: Record<string, string | undefined> = {
    run_id: state.run_id,
    run_schema_version: String(state.run_schema_version),
    created_with: state.created_with,
    created_at: state.created_at,
    run_type: state.run_type,
    bp_sha256: state.bp_sha256,
  }
  const required: string[] = [...FIELDS]
  if (state.agent_pack) {
    expected.agent_pack_name = state.agent_pack.name
    expected.agent_pack_version = state.agent_pack.version
    expected.agent_pack_digest = state.agent_pack.digest
    required.push(...PACK_FIELDS)
    if (state.agent_pack.behaviorDigest) {
      expected.agent_pack_behavior_digest = state.agent_pack.behaviorDigest
      expected.agent_pack_assets_digest = state.agent_pack.assetsDigest
      required.push('agent_pack_behavior_digest', 'agent_pack_assets_digest')
    }
  }
  const errors: string[] = []
  for (const key of new Set(duplicates)) errors.push(`RUN_RECORD.md Identity repeats the ${key} row`)
  for (const field of required) {
    const actual = data.get(field)
    if (actual !== expected[field]) errors.push(`RUN_RECORD.${field} is ${actual ?? 'missing'}, expected ${expected[field]}`)
  }
  return { ok: errors.length === 0, errors }
}

export function checkRecord(runDir: string): GateCheckResult {
  return gateData(() => checkRecordInner(runDir))
}

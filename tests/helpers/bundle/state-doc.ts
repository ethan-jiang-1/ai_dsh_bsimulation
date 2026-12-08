import fs from 'node:fs'
import path from 'node:path'

/**
 * The `state.json` fields the bundle fixtures read while driving a run. It is
 * deliberately structural: a fixture asserts on a few fields and must not pin
 * the whole product state document.
 */
export interface RunStateDoc {
  iteration?: number
  run_schema_version?: number
  basis_digest?: string | null
  bp_sha256?: string
  active_candidate?: string | null
  phase?: string
  status?: string
  run_type?: string
  run_id?: string
  created_with?: string
  [key: string]: unknown
}

/** Read one run bundle's `state.json` without leaking `any` into the fixture. */
export function readStateDoc(runDir: string): RunStateDoc {
  return JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunStateDoc
}

import fs from 'node:fs'
import path from 'node:path'
import { writeCurrent } from '../../packages/bizsim-pack/src/lib/state.ts'
import { writeAssessment, writeBasis, writePanel, writeScenarios } from './run.ts'
import { readStateDoc } from './bundle/state-doc.ts'

/** Fill a run, then strip the v8 record fields so it reads as a legacy run. */
export function makeLegacy(runDir: string): void {
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  const file = path.join(runDir, 'state.json')
  const state = readStateDoc(runDir)
  delete state.run_schema_version
  delete state.created_with
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  // A legacy bundle's compass is derived from its (version-less) state too.
  writeCurrent(runDir)
}

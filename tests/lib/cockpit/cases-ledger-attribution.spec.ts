import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

test('a closed case with an unreadable decisions ledger is attributed, not shown healthy', () => {
  const root = tempDir('bsim-cases-ledger-')
  const ws = path.join(root, 'ws')
  const runs = path.join(ws, 'runs')
  fs.mkdirSync(runs, { recursive: true })
  const runDir = path.join(runs, 'case-closed')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  // Closed terminal status: no pending ask will read the ledger on its own.
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'closed'
  state.status = 'closed_unpublished'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  const ledger = path.join(runDir, 'decisions/DECISIONS.md')
  const saved = fs.readFileSync(ledger, 'utf8')
  fs.rmSync(ledger)
  fs.mkdirSync(ledger)
  try {
    const [row] = readCases([ws])
    const caseRow = row?.runs.find(entry => entry.path === runDir)
    assert.ok(caseRow, 'the case is listed')
    assert.match(caseRow?.error ?? '', /^decisions\/DECISIONS\.md:/, `unreadable ledger is attributed: ${caseRow?.error}`)
  } finally {
    fs.rmSync(ledger, { recursive: true, force: true })
    fs.writeFileSync(ledger, saved, 'utf8')
  }
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { auditRuns } from '../../../probes/analyze/runs.mjs'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.mjs'

const bp = BP

test('run audit separates bundles, invalid state, and probe workspaces', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-audit-'))
  initRun({ runDir: path.join(root, 'runs/good'), bpPath: bp, runType: 'quick_review' })
  fs.mkdirSync(path.join(root, 'runs/bad'), { recursive: true })
  fs.writeFileSync(path.join(root, 'runs/bad/state.json'), '{}', 'utf8')
  fs.mkdirSync(path.join(root, 'runs/workspace'), { recursive: true })
  fs.mkdirSync(path.join(root, 'runs/_staging'), { recursive: true })

  const results = auditRuns(root)
  assert.deepEqual(results.map(result => result.slug).sort(), ['bad', 'good', 'workspace'])
  const good = results.find(result => result.slug === 'good')
  const bad = results.find(result => result.slug === 'bad')
  const workspace = results.find(result => result.slug === 'workspace')
  assert.ok(good)
  assert.ok(bad)
  assert.ok(workspace)
  assert.equal(good.kind, 'bundle')
  assert.equal(good.structure?.ok, true)
  assert.equal(bad.kind, 'invalid')
  assert.equal(workspace.kind, 'workspace')
})

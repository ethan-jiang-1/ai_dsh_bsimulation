import { test } from 'vitest'
import assert from 'node:assert/strict'
import { evaluateHostToolGuard } from '../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { freshRun } from '../helpers/run.ts'

function leadAgent(runDir: string, id = 'lead-r9') {
  return { session: { header: { id, cwd: runDir, agentPreset: 'lead', origin: 'user' } } }
}

function hostGuard(runDir: string, command: string) {
  return evaluateHostToolGuard({ get: () => null }, {
    name: 'bash',
    arguments: { command },
    agent: leadAgent(runDir),
  })
}

test('Lead shell fence fails closed on unmodelled writers of worker-owned artifacts', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const writes = [
    'gzip panel/verdicts/cfo.json',
    'bzip2 panel/verdicts/cfo.json',
    'zip panel/verdicts/cfo.zip panel/verdicts/cfo.json',
    'git clean -fd panel/verdicts',
    'git restore -- panel/verdicts/cfo.json',
    'git diff --output panel/verdicts/cfo.json',
    'git diff --output=panel/verdicts/cfo.json',
    'tree -o panel/verdicts/cfo.json',
    'rm -rf panel',
    'mv panel /tmp/panel',
    'cd panel/verdicts && gzip cfo.json',
    'sh -c "gzip panel/verdicts/cfo.json"',
    'printf x | sh -c "gzip panel/verdicts/cfo.json"',
  ]
  for (const command of writes) assert.ok(hostGuard(runDir, command), `must deny: ${command}`)

  for (const command of [
    'cat panel/verdicts/cfo.json',
    'head -n 5 panel/verdicts/cfo.json',
    'ls panel/verdicts',
    'grep -n verdict panel/verdicts/cfo.json',
  ]) {
    assert.equal(hostGuard(runDir, command), undefined, `must stay readable: ${command}`)
  }
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { appendAskReceipt, makeAskReceipt } from '../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BP, bsim, writeFrame } from '../helpers/run.ts'

/** One `bsim list --json` row this suite reads. */
interface ListedRun {
  question?: string
  run_schema_version?: number | null
}

interface LegacyState {
  run_schema_version?: number
  created_with?: string
}

function freshCase(directory: string, name: string, question = 'Should we enter DACH?') {
  const slug = name.replace(/^case-/, '')
  const created = bsim(['init', '--workspace', directory, '--slug', slug, '--bp', BP, '--type', 'quick_review', '--question', question])
  assert.equal(created.status, 0, created.stderr)
  return path.join(directory, 'runs', `case-${slug}`)
}

test('revise and stop keep the question pending and block framed', () => {
  const directory = path.resolve(fs.mkdtempSync(path.join('runtime', 'test-frame-')))
  try {
    for (const option of ['revise', 'stop']) {
      const runDir = freshCase(directory, `case-${option}`)
      assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', option, '--owner', 'operator']).status, 0)
      assert.equal((JSON.parse(bsim(['list', '--workspace', directory, '--json']).stdout) as { run_id: string; question?: string }[]).find(row => row.run_id === `case-${option}`)?.question, '(H0 pending)')

      writeFrame(runDir)
      const blocked = bsim(['advance', runDir, '--to', 'framed'])
      assert.equal(blocked.status, 2, `${option} must not advance`)
      assert.match(blocked.stderr, /not confirm|no frame_run decision/)
      assert.equal(readState(runDir).phase, 'intake')
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('confirm after revise reveals the exact question and advances', () => {
  const directory = path.resolve(fs.mkdtempSync(path.join('runtime', 'test-frame-')))
  try {
    const runDir = freshCase(directory, 'case-revise-confirm')
    assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'revise', '--owner', 'operator']).status, 0)
    writeFrame(runDir)
    assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
    assert.equal((JSON.parse(bsim(['list', '--workspace', directory, '--json']).stdout) as ListedRun[])[0]?.question, 'Should we enter DACH?')
    const advanced = bsim(['advance', runDir, '--to', 'framed'])
    assert.equal(advanced.status, 0, advanced.stderr)
    assert.equal(readState(runDir).phase, 'framed')
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('confirm without a real question stays blocked', () => {
  const directory = path.resolve(fs.mkdtempSync(path.join('runtime', 'test-frame-')))
  try {
    const runDir = freshCase(directory, 'case-placeholder', 'TBD in H0.')
    writeFrame(runDir)
    // writeFrame seeds a real question; restore the placeholder so this test
    // isolates the confirm-without-question case only.
    const runFile = path.join(runDir, 'RUN.md')
    fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('Should the plan hold?', 'TBD in H0.'), 'utf8')
    assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
    const blocked = bsim(['advance', runDir, '--to', 'framed'])
    assert.equal(blocked.status, 2)
    assert.match(blocked.stderr, /decision question/)
    assert.equal(readState(runDir).phase, 'intake')
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('H0 authorization provenance is explicit and human-owned', async () => {  const directory = path.resolve(fs.mkdtempSync(path.join('runtime', 'test-frame-')))
  try {
    const authorizedDir = freshCase(directory, 'case-auth-yes')
    appendAskReceipt(authorizedDir, makeAskReceipt({ sessionId: 'session-frame-yes', callId: 'call-auth-yes', source: 'tools_result', answerCount: 1 }))
    assert.equal(bsim(['decide', authorizedDir, '--type', 'frame_run', '--option', 'confirm', '--authorize-candidates', '--call-id', 'call-auth-yes']).status, 0)

    const operatorDir = freshCase(directory, 'case-auth-operator')
    const rejected = bsim(['decide', operatorDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator', '--authorize-candidates'])
    assert.equal(rejected.status, 2)
    assert.match(rejected.stderr, /owner human/)

    const plainDir = freshCase(directory, 'case-auth-no')
    appendAskReceipt(plainDir, makeAskReceipt({ sessionId: 'session-frame-no', callId: 'call-auth-no', source: 'tools_result', answerCount: 1 }))
    assert.equal(bsim(['decide', plainDir, '--type', 'frame_run', '--option', 'confirm', '--call-id', 'call-auth-no']).status, 0)

  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('a legacy run without H0 confirm stays pending and cannot advance', () => {
  const directory = path.resolve(fs.mkdtempSync(path.join('runtime', 'test-frame-')))
  try {
    const runDir = freshCase(directory, 'case-legacy')
    writeFrame(runDir)
    // Strip the schema fields to make this a legacy bundle; its bytes must
    // stay unmigrated by the advance attempt.
    const stateFile = path.join(runDir, 'state.json')
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as LegacyState
    delete state.run_schema_version
    delete state.created_with
    fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
    const runBefore = fs.readFileSync(path.join(runDir, 'RUN.md'), 'utf8')

    const blocked = bsim(['advance', runDir, '--to', 'framed'])
    assert.equal(blocked.status, 2)
    assert.match(blocked.stderr, /confirm/)
    assert.equal((JSON.parse(bsim(['list', '--workspace', directory, '--json']).stdout) as ListedRun[])[0]?.run_schema_version, null)
    assert.equal((JSON.parse(bsim(['list', '--workspace', directory, '--json']).stdout) as ListedRun[])[0]?.question, '(H0 pending)')
    assert.equal(fs.readFileSync(path.join(runDir, 'RUN.md'), 'utf8'), runBefore)
    assert.equal('run_schema_version' in JSON.parse(fs.readFileSync(stateFile, 'utf8')), false)

    assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
    const advanced = bsim(['advance', runDir, '--to', 'framed'])
    assert.equal(advanced.status, 0, advanced.stderr)
    assert.equal((JSON.parse(bsim(['list', '--workspace', directory, '--json']).stdout) as ListedRun[])[0]?.question, 'Should we enter DACH?')
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

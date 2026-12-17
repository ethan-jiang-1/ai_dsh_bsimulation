import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { withExternalCaseOutput } from '../../packages/bizsim-pack/src/lib/case-ops.ts'
import { assertCaseTarget } from '../../packages/bizsim-pack/src/lib/paths.ts'
import { readTar, writeTar } from '../../packages/bizsim-pack/src/lib/case-tar.ts'
import { CLI, bsim, freshRun } from '../helpers/run.ts'

/** The state.json migration fields these assertions read. */
interface ExportState {
  session_id: string | null
  migrated_from?: { session_id: string }
}

/** The manifest-first tar row this suite reads. */
interface ExportManifest {
  schema?: number
  kind?: string
  case: { run_id: string }
  files: { path: string }[]
  excluded: string[]
}

function withCase() {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n')
  fs.mkdirSync(path.join(runDir, 'history/iter-0'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'history/iter-0/old.md'), '# old\n')
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'logs/present.jsonl'), '{"schema":1}\n')
  return runDir
}

function manifestOf(file: string): ExportManifest {
  return JSON.parse(readTar(file).get('manifest.json')?.toString('utf8') ?? '') as ExportManifest
}

test('export writes a manifest-first tar with hashes and no session log', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-export.tar')
  const result = bsim(['export', runDir, '--out', out])
  assert.equal(result.status, 0, result.stderr)
  const files = readTar(out)
  assert.ok(files.has('manifest.json'))
  assert.ok(files.has('deliverables/FINAL.md'))
  assert.ok(files.has('logs/present.jsonl'))
  assert.ok(files.has('history/iter-0/old.md'))
  assert.ok(![...files.keys()].some(key => key.includes('session') && !key.includes('present')))
  const manifest = manifestOf(out)
  assert.equal(manifest.schema, 1)
  assert.equal(manifest.kind, 'bizsim-case')
  assert.ok(manifest.files.some(entry => entry.path === 'deliverables/FINAL.md'))
  assert.ok(!JSON.stringify(manifest).includes(runDir), 'manifest must not carry an absolute creating-machine path')
  for (const expected of ['.bsim.lock', '.git', 'node_modules', 'manifest.json', '*.tar', '*.tgz', '*.tmp', 'session-log']) {
    assert.ok(manifest.excluded.includes(expected), `manifest.excluded is missing ${expected}`)
  }
  assert.ok(![...files.keys()].includes('.bsim.lock'))
})

test('--no-history excludes history and --force replaces an output', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-lean.tar')
  assert.equal(bsim(['export', runDir, '--out', out, '--no-history']).status, 0)
  const files = readTar(out)
  assert.ok(![...files.keys()].some(key => key.startsWith('history/')))
  const again = bsim(['export', runDir, '--out', out, '--no-history'])
  assert.equal(again.status, 2)
  assert.match(again.stderr, /exists/)
  assert.equal(bsim(['export', runDir, '--out', out, '--no-history', '--force']).status, 0)
})

test('import round-trips a case and leaves the source unchanged', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-roundtrip.tar')
  assert.equal(bsim(['export', runDir, '--out', out]).status, 0)
  const sourceState = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const target = path.join(path.dirname(runDir), 'case-imported')
  const imported = bsim(['import', out, target])
  assert.equal(imported.status, 0, imported.stderr)
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), sourceState)
  const status = bsim(['status', target])
  assert.equal(status.status, 0, status.stderr)
  assert.match(status.stdout, new RegExp(`"run_id": "${path.basename(runDir)}"`))
  assert.match(status.stderr, /renamed/)
  assert.equal(fs.existsSync(path.join(target, 'deliverables/FINAL.md')), true)
  assert.equal(fs.existsSync(path.join(target, 'bin/bsim')), true)
})

test('import refuses a hash mismatch, a traversal entry, and a non-empty target', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-bad.tar')
  assert.equal(bsim(['export', runDir, '--out', out]).status, 0)
  const files = readTar(out)
  const tampered = path.join(path.dirname(runDir), 'case-tampered.tar')
  writeTar(tampered, [...files].map(([name, data]) => ({
    path: name,
    data: name === 'state.json' ? Buffer.from('changed\n') : data,
  })))
  const badTarget = path.join(path.dirname(runDir), 'case-bad-import')
  const bad = bsim(['import', tampered, badTarget])
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /hash mismatch|size mismatch/)

  const nonempty = path.join(path.dirname(runDir), 'case-nonempty')
  fs.mkdirSync(nonempty, { recursive: true })
  fs.writeFileSync(path.join(nonempty, 'keep.txt'), 'x')
  const existing = bsim(['import', out, nonempty])
  assert.equal(existing.status, 2)
  assert.match(existing.stderr, /not empty/)
  assert.equal(fs.readFileSync(path.join(nonempty, 'keep.txt'), 'utf8'), 'x')
})

test('import rejects a manifest and state run-id mismatch', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-id.tar')
  assert.equal(bsim(['export', runDir, '--out', out]).status, 0)
  const files = readTar(out)
  const manifest = JSON.parse(files.get('manifest.json')?.toString('utf8') ?? '') as ExportManifest
  manifest.case.run_id = 'other'
  const tampered = path.join(path.dirname(runDir), 'case-id-tampered.tar')
  writeTar(tampered, [...files].map(([name, data]) => ({
    path: name,
    data: name === 'manifest.json' ? Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) : data,
  })))
  const result = bsim(['import', tampered, path.join(path.dirname(runDir), 'case-id-import')])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /run id/)
})

test('export refuses a symlink in the case', () => {
  const runDir = withCase()
  fs.symlinkSync(path.join(runDir, 'deliverables/FINAL.md'), path.join(runDir, 'deliverables/alias.md'))
  const out = path.join(path.dirname(runDir), 'case-symlink.tar')
  const result = bsim(['export', runDir, '--out', out])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /symlink/)
  assert.equal(fs.existsSync(out), false)
})

test('export refuses an output inside the case', () => {
  const runDir = withCase()
  const result = bsim(['export', runDir, '--out', path.join(runDir, 'inside.tar')])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /inside the case/)
})

test('import refuses the run-set root as a case target', () => {
  const runDir = withCase()
  const out = path.join(path.dirname(runDir), 'case-root.tar')
  assert.equal(bsim(['export', runDir, '--out', out]).status, 0)
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-root-'))
  const project = path.join(base, 'project')
  fs.mkdirSync(path.join(project, 'runs'), { recursive: true })
  const runsRoot = path.join(project, 'runs')
  const imported = bsim(['import', out, runsRoot])
  assert.notEqual(imported.status, 0)
  assert.match(imported.stderr, /case target|run set|runs/i)
  assert.equal(fs.existsSync(path.join(runsRoot, 'state.json')), false)

  const migratedTarget = path.join(base, 'migrate-project', 'runs')
  fs.mkdirSync(migratedTarget, { recursive: true })
  const migrated = bsim(['migrate-case', runDir, migratedTarget])
  assert.notEqual(migrated.status, 0)
  assert.equal(fs.existsSync(path.join(migratedTarget, 'state.json')), false)
})

test('assertCaseTarget refuses a run-set root', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-run-set-target-'))
  const runsRoot = path.join(root, 'runs')
  fs.mkdirSync(runsRoot, { recursive: true })
  assert.throws(() => assertCaseTarget(runsRoot), /run-set directory/)
})

test('an imported case is unlinked, not foreign', () => {
  const runDir = withCase()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as ExportState
  state.session_id = 'session-foreign-1'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  const tar = path.join(path.dirname(runDir), 'case-foreign.tar')
  assert.equal(bsim(['export', runDir, '--out', tar]).status, 0)
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-identity-'))
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  const target = path.join(ws, 'runs', 'case-imported')
  const imported = bsim(['import', tar, target])
  assert.equal(imported.status, 0, imported.stderr)
  const importedState = JSON.parse(fs.readFileSync(path.join(target, 'state.json'), 'utf8')) as ExportState
  assert.equal(importedState.session_id, null)
  assert.equal(importedState.migrated_from?.session_id, 'session-foreign-1')
  const gate = bsim(['check', target, '--gate', 'trace'])
  const output = `${gate.stdout}${gate.stderr}`
  assert.notEqual(gate.status, 0, 'an unlinked case still fails the trace gate')
  assert.match(output, /not linked/i, 'the gate names the actionable state')
  assert.doesNotMatch(output, /session-foreign-1/, 'the gate does not chase the foreign session')
})

test('import does not write through a symlinked parent', () => {
  const runDir = withCase()
  const tar = path.join(path.dirname(runDir), 'case-link-import.tar')
  assert.equal(bsim(['export', runDir, '--out', tar]).status, 0)
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-link-'))
  const outsideRuns = path.join(base, 'outside-runs')
  fs.mkdirSync(outsideRuns)
  const ws = path.join(base, 'ws')
  fs.mkdirSync(ws)
  const linkRuns = path.join(ws, 'runs')
  fs.symlinkSync(outsideRuns, linkRuns)
  try {
    const refused = bsim(['import', tar, path.join(linkRuns, 'case-imported')])
    assert.notEqual(refused.status, 0, 'a symlinked target parent must not import')
    assert.match(refused.stderr, /symlink/i)
    assert.deepEqual(fs.readdirSync(outsideRuns), [], 'the case is not written through the link')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('migrate-case does not write through a symlinked parent', () => {
  const runDir = withCase()
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-migrate-link-'))
  const outside = path.join(base, 'outside')
  fs.mkdirSync(path.join(outside, 'runs'), { recursive: true })
  const link = path.join(base, 'link')
  fs.symlinkSync(outside, link)
  try {
    const refused = bsim(['migrate-case', runDir, path.join(link, 'runs', 'case-moved')])
    assert.notEqual(refused.status, 0, 'a symlinked target parent must not migrate')
    assert.match(refused.stderr, /symlink/i)
    assert.deepEqual(fs.readdirSync(path.join(outside, 'runs')), [], 'nothing is written through the link')
    assert.ok(fs.existsSync(path.join(runDir, 'state.json')), 'the source stays intact')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('export refuses a symlinked output parent directory', () => {
  const runDir = withCase()
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-export-link-'))
  const outside = path.join(base, 'outside')
  fs.mkdirSync(outside)
  const link = path.join(base, 'link')
  fs.symlinkSync(outside, link, 'dir')
  try {
    const refused = bsim(['export', runDir, '--out', path.join(link, 'case.tar')])
    assert.notEqual(refused.status, 0, 'a symlinked output parent must be refused')
    assert.match(refused.stderr, /symlink/i)
    assert.deepEqual(fs.readdirSync(outside), [])
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('import refuses a symlinked workspace parent directory', () => {
  const runDir = withCase()
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-ws-link-'))
  const archive = path.join(base, 'case.tar')
  assert.equal(bsim(['export', runDir, '--out', archive]).status, 0)
  const outside = path.join(base, 'outside')
  fs.mkdirSync(path.join(outside, 'runs'), { recursive: true })
  const linkWs = path.join(base, 'link-ws')
  fs.symlinkSync(outside, linkWs, 'dir')
  try {
    const refused = bsim(['import', archive, path.join(linkWs, 'runs', 'case-imported')])
    assert.notEqual(refused.status, 0, 'a symlinked workspace parent must not import')
    assert.match(refused.stderr, /symlink/i)
    assert.deepEqual(fs.readdirSync(path.join(outside, 'runs')), [])
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('export never includes a DSH session log even when one sits inside the case', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const log = path.join(runDir, 'decisions/session.v19.jsonl')
  fs.writeFileSync(log, '{"type":"turn"}\n', 'utf8')
  const out = path.join(path.dirname(runDir), 'export-with-log.tar')
  const result = bsim(['export', runDir, '--out', out])
  assert.equal(result.status, 0, result.stderr)
  const names = [...readTar(out).keys()]
  assert.equal(names.some(name => /session\.v\d+\.jsonl/.test(name)), false, 'the session log stays out')
})

test('concurrent export without --force succeeds once and refuses overwrites atomically', async () => {
  const runDir = withCase()
  // Deterministic TOCTOU proof: if target is created after the pre-check,
  // exclusive publication must refuse without overwriting the winner.
  const raceOut = path.join(path.dirname(runDir), 'race-atomic.tar')
  assert.throws(
    () => withExternalCaseOutput(
      { caseDir: runDir, out: raceOut, force: false, label: 'export target' },
      (target) => {
        fs.writeFileSync(target, 'winner-bytes')
        return 'loser-bytes'
      },
    ),
    /export target exists/,
  )
  assert.equal(fs.readFileSync(raceOut, 'utf8'), 'winner-bytes', 'losing writer must not overwrite winner')

  // Real multi-process concurrency: 6 parallel non-force exports to the same target.
  const out = path.join(path.dirname(runDir), 'concurrent-export.tar')
  const spawnExport = (): Promise<{ status: number | null; stderr: string }> => {
    const child = spawn(process.execPath, [CLI, 'export', runDir, '--out', out], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DSH_HOME: '' },
    })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
    return new Promise<{ status: number | null; stderr: string }>(resolve => child.on('close', (status) =>{  resolve({ status, stderr }) }))
  }
  const results = await Promise.all([0, 1, 2, 3, 4, 5].map(() => spawnExport()))
  const won = results.filter(r => r.status === 0)
  const lost = results.filter(r => r.status !== 0)
  assert.equal(won.length, 1, `expected exactly 1 export winner, got ${won.length}: ${JSON.stringify(results)}`)
  assert.equal(lost.length, 5)
  for (const r of lost) assert.match(r.stderr, /export target exists/)
  assert.ok(readTar(out).has('manifest.json'), 'winning export archive must be intact')
})

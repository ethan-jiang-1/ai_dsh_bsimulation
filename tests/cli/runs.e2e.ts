import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { listRuns } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.ts'
import { spawnSync } from 'node:child_process'
import { BP, CLI, bsim, writeBasis } from '../helpers/run.ts'
import { makeLegacy } from '../helpers/legacy.ts'

/** One `bsim list --json` row this suite reads. */
interface RunListRow {
  run_id: string
  dir: string
  question?: string
  renamed?: boolean
  run_schema_version?: number | null
  error?: string
}

function root() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-runs-'))
}

/** A project workspace; runs live under `<workspace>/runs/case-<slug>`. */
function workspace() {
  return root()
}

function runsDir(ws: string): string {
  return path.join(ws, 'runs')
}

function initBundle(ws: string, slug: string): string {
  const result = bsim(['init', '--workspace', ws, '--slug', slug, '--bp', BP, '--type', 'quick_review'], { BSIM_WORKSPACE: '' })
  assert.equal(result.status, 0, result.stderr)
  return path.join(runsDir(ws), `case-${slug}`)
}

function list(ws: string, extra: string[] = []) {
  return bsim(['list', '--workspace', ws, ...extra], { BSIM_WORKSPACE: '', BSIM_CASES: '' })
}

test('help lists list and index', () => {
  const { status, stdout } = bsim(['--help'])
  assert.equal(status, 0)
  assert.match(stdout, /bsim list --workspace <dir>/)
  assert.match(stdout, /bsim index --workspace <dir>/)
})

test('list shows every run without selecting a latest', () => {
  const ws = workspace()
  initBundle(ws, 'a')
  initBundle(ws, 'b')

  const text = list(ws)
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /\bcase-a\b/)
  assert.match(text.stdout, /\bcase-b\b/)
  assert.doesNotMatch(text.stdout, /latest/i)
  assert.match(text.stdout, /\(H0 pending\)/)

  const json = list(ws, ['--json'])
  assert.equal(json.status, 0, json.stderr)
  const rows = JSON.parse(json.stdout) as RunListRow[]
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map(row => row.run_id), ['case-a', 'case-b'])
  assert.equal(rows.some(row => 'latest' in row), false)
  assert.equal(rows[0]?.run_schema_version, 11)
})

test('index is derived and never writes state', () => {
  const ws = workspace()
  const a = initBundle(ws, 'a')
  initBundle(ws, 'b')
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8')
  const result = bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' })
  assert.equal(result.status, 0, result.stderr)
  const indexFile = path.join(runsDir(ws), 'INDEX.md')
  const index = fs.readFileSync(indexFile, 'utf8')
  assert.match(index, /Cases \(derived\)/)
  assert.match(index, /\| case-a \|/)
  assert.match(index, /\| case-b \|/)
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(indexFile).mode & 0o777, 0o600)
  }
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before)
})

test('the run-set index is manual and byte-identical when nothing changed', () => {
  const ws = workspace()
  initBundle(ws, 'a')
  assert.equal(bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' }).status, 0)
  const indexFile = path.join(runsDir(ws), 'INDEX.md')
  const first = fs.readFileSync(indexFile, 'utf8')
  assert.match(first, /Cases \(derived\)/)
  assert.equal(bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' }).status, 0)
  assert.equal(fs.readFileSync(indexFile, 'utf8'), first)
})

test('the run-set view says case and keeps run_id in JSON', () => {
  const ws = workspace()
  initBundle(ws, 'a')
  initBundle(ws, 'b')

  const text = list(ws)
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /^case\s+run_type/m)
  assert.match(text.stdout, /case-a/)
  assert.doesNotMatch(text.stdout, /latest/i)

  const json = JSON.parse(list(ws, ['--json']).stdout) as RunListRow[]
  assert.deepEqual(json.map(row => row.run_id), ['case-a', 'case-b'])
  assert.equal(json.some(row => 'latest' in row), false)

  const indexed = bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' })
  assert.equal(indexed.status, 0, indexed.stderr)
  const index = fs.readFileSync(path.join(runsDir(ws), 'INDEX.md'), 'utf8')
  assert.match(index, /^# Cases \(derived\)/m)
  assert.match(index, /\| case \|/)
  assert.match(index, /\| case-a \|/)
  assert.equal(fs.existsSync(path.join(ws, 'state.json')), false)
})

test('the question appears in list and index after H0', () => {
  const ws = workspace()
  const a = initBundle(ws, 'a')
  const runFile = path.join(a, 'RUN.md')
  fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should we enter DACH?'), 'utf8')
  assert.equal(bsim(['decide', a, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
  const listed = list(ws)
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /Should we enter DACH\?/)
  assert.doesNotMatch(listed.stdout, /\(H0 pending\)/)
  bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' })
  const index = fs.readFileSync(path.join(runsDir(ws), 'INDEX.md'), 'utf8')
  assert.match(index, /Should we enter DACH\?/)
})

test('init preserves the submitted question but lists it as pending before H0 confirmation', () => {
  const ws = workspace()
  const slug = 'question'
  const question = 'Should we enter DACH?'
  const created = bsim(['init', '--workspace', ws, '--slug', slug, '--bp', BP, '--type', 'quick_review', '--question', question], { BSIM_WORKSPACE: '' })
  assert.equal(created.status, 0, created.stderr)
  const runDir = path.join(runsDir(ws), `case-${slug}`)
  assert.ok(fs.readFileSync(path.join(runDir, 'RUN.md'), 'utf8').includes(question))

  const pending = JSON.parse(list(ws, ['--json']).stdout) as RunListRow[]
  assert.equal(pending[0]?.question, '(H0 pending)')

  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
  const confirmed = JSON.parse(list(ws, ['--json']).stdout) as RunListRow[]
  assert.equal(confirmed[0]?.question, question)

  const empty = bsim(['init', '--workspace', ws, '--slug', 'invalid-empty', '--bp', BP, '--type', 'quick_review', '--question', ''], { BSIM_WORKSPACE: '' })
  assert.equal(empty.status, 2)
  assert.match(empty.stderr, /missing --question <value>/)
  assert.equal(fs.existsSync(path.join(runsDir(ws), 'case-invalid-empty')), false)

  const multiline = bsim(['init', '--workspace', ws, '--slug', 'invalid-lines', '--bp', BP, '--type', 'quick_review', '--question', 'two lines\nare not one question'], { BSIM_WORKSPACE: '' })
  assert.equal(multiline.status, 2)
  assert.match(multiline.stderr, /question must be a non-empty single line/)
  assert.equal(fs.existsSync(path.join(runsDir(ws), 'case-invalid-lines')), false)
})

test('a copied case lists without a sibling and keeps its state', () => {
  const source = workspace()
  const a = initBundle(source, 'a')
  const target = workspace()
  fs.mkdirSync(runsDir(target), { recursive: true })
  fs.cpSync(a, path.join(runsDir(target), 'case-a'), { recursive: true })
  const rows = JSON.parse(list(target, ['--json']).stdout) as RunListRow[]
  assert.deepEqual(rows.map(row => row.run_id), ['case-a'])
  const status = bsim(['status', path.join(runsDir(target), 'case-a')])
  assert.equal(status.status, 0, status.stderr)
  assert.equal((JSON.parse(status.stdout) as { run_id: string }).run_id, 'case-a')
})

test('a renamed directory warns but keeps the state run_id', () => {
  const ws = workspace()
  const a = initBundle(ws, 'a')
  const renamed = path.join(runsDir(ws), 'renamed')
  fs.renameSync(a, renamed)

  const status = bsim(['status', renamed])
  assert.equal(status.status, 0, status.stderr)
  assert.match(status.stderr, /renamed/)
  assert.match(status.stderr, /state\.run_id case-a/)

  const rows = JSON.parse(list(ws, ['--json']).stdout) as RunListRow[]
  assert.equal(rows[0]?.run_id, 'case-a')
  assert.equal(rows[0]?.renamed, true)
})

test('a legacy run is marked and the record gate reports LEGACY, not PASS', () => {
  const ws = workspace()
  const a = initBundle(ws, 'a')
  makeLegacy(a)

  const rows = JSON.parse(list(ws, ['--json']).stdout) as RunListRow[]
  assert.equal(rows[0]?.run_schema_version, null)

  const record = bsim(['check', a, '--gate', 'record'])
  assert.equal(record.status, 0)
  assert.match(record.stdout, /^LEGACY record/)
  assert.doesNotMatch(record.stdout, /^PASS/m)

  const structure = bsim(['check', a, '--gate', 'structure'])
  assert.equal(structure.status, 0, structure.stdout)
})

test('digest prints the current Basis digest without writing state', () => {
  const ws = workspace()
  const a = initBundle(ws, 'a')
  writeBasis(a)
  const before = fs.readFileSync(path.join(a, 'state.json'), 'utf8')
  const result = bsim(['digest', a])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^[a-f0-9]{64}\n$/)
  assert.equal(fs.readFileSync(path.join(a, 'state.json'), 'utf8'), before)
})

test('index refuses to overwrite a non-derived INDEX.md', () => {
  const ws = workspace()
  fs.mkdirSync(runsDir(ws), { recursive: true })
  const file = path.join(runsDir(ws), 'INDEX.md')
  fs.writeFileSync(file, 'user data\n')
  const result = bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /refusing to overwrite/)
  assert.equal(fs.readFileSync(file, 'utf8'), 'user data\n')
})

test('index refuses a symlinked INDEX.md and listRuns flags an escaping state symlink', () => {
  const ws = workspace()
  const runs = runsDir(ws)
  fs.mkdirSync(runs, { recursive: true })
  const outside = path.join(path.dirname(ws), 'outside-index.md')
  fs.writeFileSync(outside, '# Cases (derived)\nkeep\n')
  fs.symlinkSync(outside, path.join(runs, 'INDEX.md'))

  const result = bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /G18|symlink/i)
  assert.equal(fs.readFileSync(outside, 'utf8'), '# Cases (derived)\nkeep\n')

  const evilCase = path.join(runs, 'case-link')
  fs.mkdirSync(evilCase, { recursive: true })
  const outsideState = path.join(path.dirname(ws), 'outside-state.json')
  fs.writeFileSync(outsideState, JSON.stringify({ run_id: 'outside' }))
  fs.symlinkSync(outsideState, path.join(evilCase, 'state.json'))
  const rows = listRuns(runs)
  const row = rows.find(entry => entry.dir === 'case-link')
  assert.ok(row?.error, 'escaping state.json symlink must report an error row')
  assert.match(row.error, /G18/)
})

test('list requires a workspace and never falls back to the cwd', () => {
  const ws = workspace()
  const missing = path.join(ws, 'missing')
  const result = bsim(['list', '--workspace', missing], { BSIM_WORKSPACE: '', BSIM_CASES: '' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /does not exist/)
  const removed = bsim(['list'], { BSIM_CASES: ws, BSIM_WORKSPACE: '' })
  assert.equal(removed.status, 2)
  assert.match(removed.stderr, /BSIM_CASES was removed in 0\.3\.0/)
})

test('listRuns skips hidden and stateless dirs and reports an invalid state', () => {
  const directory = root()
  const good = path.join(directory, 'case-good')
  fs.mkdirSync(good)
  fs.writeFileSync(path.join(good, 'state.json'), JSON.stringify({ run_id: 'good' }))
  fs.mkdirSync(path.join(directory, 'case-empty'))
  fs.mkdirSync(path.join(directory, '.hidden'))
  const bad = path.join(directory, 'case-bad')
  fs.mkdirSync(bad)
  fs.writeFileSync(path.join(bad, 'state.json'), '{bad')
  const rows = listRuns(directory)
  assert.deepEqual(rows.map(row => row.dir), ['case-bad', 'case-good'])
  const badRow = rows.find(entry => entry.dir === 'case-bad')
  assert.ok(badRow?.error, 'the invalid state row must report an error')
  assert.match(badRow.error, /JSON|state/)

  const notDir = path.join(path.dirname(directory), 'runs-file')
  fs.writeFileSync(notDir, 'not a dir\n')
  assert.throws(() => listRuns(notDir), /not a run set directory/)
})

test('list and index name a runs file instead of throwing ENOTDIR', () => {
  const ws = workspace()
  fs.writeFileSync(runsDir(ws), 'not a directory\n', 'utf8')
  for (const command of ['list', 'index']) {
    const result = bsim([command, '--workspace', ws], { BSIM_WORKSPACE: '', BSIM_CASES: '' })
    assert.equal(result.status, 2, `${command}: ${result.stderr}`)
    assert.match(result.stderr, /runs is a file|is a file, not a run set/)
    assert.doesNotMatch(result.stderr, /ENOTDIR/)
  }
})

test('list and index refuse a run bundle as workspace', () => {
  const ws = workspace()
  const run = initBundle(ws, 'a')
  const listed = bsim(['list', '--workspace', run], { BSIM_WORKSPACE: '' })
  assert.equal(listed.status, 2, listed.stdout)
  assert.match(listed.stderr, /run bundle/)
  const indexed = bsim(['index', '--workspace', run], { BSIM_WORKSPACE: '' })
  assert.equal(indexed.status, 2)
  assert.match(indexed.stderr, /run bundle/)
  assert.equal(fs.existsSync(path.join(run, 'runs')), false, 'a refused index wrote into the run')
})

test('a valueless --workspace is a usage error', () => {
  const ws = workspace()
  initBundle(ws, 'a')
  const env = { ...process.env, DSH_HOME: '', BSIM_WORKSPACE: '', BSIM_CASES: '' }
  const result = spawnSync(process.execPath, [CLI, 'list', '--workspace'], { cwd: ws, encoding: 'utf8', env })
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /missing --workspace/)
})


test('index refuses a directory or unreadable INDEX.md with a named error', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-index-'))
  const runs = path.join(workspace, 'runs')
  fs.mkdirSync(runs, { recursive: true })
  fs.mkdirSync(path.join(runs, 'INDEX.md'))
  const result = bsim(['index', '--workspace', workspace])
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /INDEX\.md is a directory, not a file/)

  // A regular but unreadable index is named too (skip when chmod cannot bite).
  fs.rmdirSync(path.join(runs, 'INDEX.md'))
  fs.writeFileSync(path.join(runs, 'INDEX.md'), '# Cases (derived)\n', 'utf8')
  fs.chmodSync(path.join(runs, 'INDEX.md'), 0o000)
  const unreadable = bsim(['index', '--workspace', workspace])
  if (unreadable.status !== 0) assert.match(unreadable.stderr, /INDEX\.md is unreadable|not a generated case index/)
  fs.chmodSync(path.join(runs, 'INDEX.md'), 0o600)
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { CLI, bsim as runBsim } from '../helpers/run.ts'
import { tempDir } from '../helpers/paths.ts'

/** The state.json fields these assertions read. */
interface CaseState {
  run_id?: string
  phase?: string
  language?: string
}


function tmp() {
  return tempDir('bsim-case-create-')
}

function bsim(args: string[], env: Record<string, string | undefined> = {}) {
  return runBsim(args, { DSH_HOME: '', ...env })
}

function bpFile(base: string) {
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  return bp
}

function snapshot(dir: string) {
  const out: Record<string, unknown> = {}
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name)
    const stat = fs.lstatSync(full)
    if (stat.isDirectory()) out[name] = snapshot(full)
    else out[name] = { size: stat.size, mtimeMs: stat.mtimeMs, text: fs.readFileSync(full, 'utf8') }
  }
  return out
}

test('init refuses an invalid slug before it creates a run set', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)

  const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'BAD_SLUG'])

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /slug must match/)
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'a rejected init must not create the run set')
})

test('init refuses an invalid question before creating a run set', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)
  for (const question of ['', 'two\nlines']) {
    const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'badq', '--question', question])
    assert.notEqual(result.status, 0, `question ${JSON.stringify(question)} must be refused`)
    assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'a refused question must not create a run set')
  }
})

test('init refuses bad input without touching an existing run set', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)
  assert.equal(bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'first']).status, 0)

  const runs = path.join(ws, 'runs')
  const before = snapshot(runs)

  const rejected = [
    ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'BAD_SLUG'],
    ['init', '--workspace', ws, '--bp', path.join(base, 'nope.md'), '--type', 'quick_review'],
    ['init', '--workspace', ws, '--bp', bp, '--type', 'unsupported'],
    ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'first'],
  ]
  for (const args of rejected) {
    assert.notEqual(bsim(args).status, 0, `expected a refusal: ${args.join(' ')}`)
  }
  assert.deepEqual(snapshot(runs), before, 'a rejected init must not write in an existing run set')
})

test('init refuses a run bundle as workspace and writes nothing inside it', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)
  assert.equal(bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'outer']).status, 0)
  const outer = path.join(ws, 'runs', 'case-outer')

  const nested = bsim(['init', '--workspace', outer, '--bp', bp, '--type', 'quick_review', '--slug', 'inner'])

  assert.notEqual(nested.status, 0)
  assert.match(nested.stderr, /run bundle, not a project directory/)
  assert.equal(fs.existsSync(path.join(outer, 'runs')), false, 'the refused init must not create a nested run set')
})

test('two concurrent init calls for one slug leave exactly one case', async () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)
  const args = ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'race']

  const runOnce = () => new Promise<{ code: number | null; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      env: { ...process.env, DSH_HOME: '' },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
    child.on('error', reject)
    child.on('close', (code) =>{  resolve({ code, stderr }) })
  })

  const results = await Promise.all([runOnce(), runOnce()])
  const winners = results.filter(result => result.code === 0)
  assert.equal(winners.length, 1, `expected one winner, got ${JSON.stringify(results)}`)

  const runs = path.join(ws, 'runs')
  const cases = fs.readdirSync(runs).filter(name => name.startsWith('case-'))
  assert.deepEqual(cases, ['case-race'], 'the loser must not leave a second case directory')
  const state = JSON.parse(fs.readFileSync(path.join(runs, 'case-race', 'state.json'), 'utf8')) as CaseState
  assert.equal(state.run_id, 'case-race')
  assert.equal(state.phase, 'intake')
})

test('init records the delivery language, defaults to zh, and refuses an unknown one', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)

  const zh = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'zh-case'])
  assert.equal(zh.status, 0, zh.stderr)
  const zhState = JSON.parse(fs.readFileSync(path.join(ws, 'runs', 'case-zh-case', 'state.json'), 'utf8')) as CaseState
  assert.equal(zhState.language, 'zh')
  assert.match(fs.readFileSync(path.join(ws, 'runs', 'case-zh-case', 'CURRENT.md'), 'utf8'), /- language: zh/)

  const en = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'en-case', '--language', 'en'])
  assert.equal(en.status, 0, en.stderr)
  const enState = JSON.parse(fs.readFileSync(path.join(ws, 'runs', 'case-en-case', 'state.json'), 'utf8')) as CaseState
  assert.equal(enState.language, 'en')
  assert.match(fs.readFileSync(path.join(ws, 'runs', 'case-en-case', 'CURRENT.md'), 'utf8'), /- language: en/)

  const bad = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'fr-case', '--language', 'fr'])
  assert.notEqual(bad.status, 0)
  assert.match(bad.stderr, /invalid language/)
  assert.equal(fs.existsSync(path.join(ws, 'runs', 'case-fr-case')), false, 'a rejected language creates no run')
})

test('init resolves the interface locale, records its provenance, and warns on the default', () => {
  const base = tmp()
  const bp = bpFile(base)

  // The client records the active interface locale in the workspace settings.
  const enWorkspace = path.join(base, 'project-en')
  fs.mkdirSync(path.join(enWorkspace, 'runs'), { recursive: true })
  fs.writeFileSync(path.join(enWorkspace, 'runs', '_run-settings.json'), `${JSON.stringify({ v: 1, locale: 'en' })}\n`)

  const followed = bsim(['init', '--workspace', enWorkspace, '--bp', bp, '--type', 'quick_review', '--slug', 'ui-en'])
  assert.equal(followed.status, 0, followed.stderr)
  assert.doesNotMatch(followed.stderr, /no interface language recorded/)
  const followedRun = path.join(enWorkspace, 'runs', 'case-ui-en')
  assert.equal((JSON.parse(fs.readFileSync(path.join(followedRun, 'state.json'), 'utf8')) as CaseState).language, 'en')
  assert.match(fs.readFileSync(path.join(followedRun, 'CURRENT.md'), 'utf8'), /- language: en/)
  assert.match(
    fs.readFileSync(path.join(followedRun, 'logs/checks.md'), 'utf8'),
    /language=en language_source=settings/,
    'the run records that the interface locale supplied the language',
  )

  // An explicit flag wins over the recorded locale.
  const explicit = bsim(['init', '--workspace', enWorkspace, '--bp', bp, '--type', 'quick_review', '--slug', 'ui-zh', '--language', 'zh'])
  assert.equal(explicit.status, 0, explicit.stderr)
  const explicitRun = path.join(enWorkspace, 'runs', 'case-ui-zh')
  assert.equal((JSON.parse(fs.readFileSync(path.join(explicitRun, 'state.json'), 'utf8')) as CaseState).language, 'zh')
  assert.match(fs.readFileSync(path.join(explicitRun, 'logs/checks.md'), 'utf8'), /language=zh language_source=explicit/)

  // No recorded source: zh remains the default, but it is named, recorded, and
  // the command warns instead of pretending the interface said Chinese.
  const plainWorkspace = path.join(base, 'project-plain')
  fs.mkdirSync(plainWorkspace)
  const fallback = bsim(['init', '--workspace', plainWorkspace, '--bp', bp, '--type', 'quick_review', '--slug', 'ui-default'])
  assert.equal(fallback.status, 0, fallback.stderr)
  assert.match(fallback.stderr, /no interface language recorded/)
  assert.match(fallback.stderr, /using zh/)
  const fallbackRun = path.join(plainWorkspace, 'runs', 'case-ui-default')
  assert.equal((JSON.parse(fs.readFileSync(path.join(fallbackRun, 'state.json'), 'utf8')) as CaseState).language, 'zh')
  assert.match(fs.readFileSync(path.join(fallbackRun, 'logs/checks.md'), 'utf8'), /language=zh language_source=default/)
})

test('an unreadable BP leaves a fresh workspace without runs', { skip: process.platform === 'win32' }, () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = bpFile(base)
  fs.chmodSync(bp, 0o000)
  try {
    const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--question', 'Q?'])
    assert.notEqual(result.status, 0)
    assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'a rejected init left a run set')
    assert.deepEqual(fs.readdirSync(ws), [])
  } finally {
    fs.chmodSync(bp, 0o644)
  }
})

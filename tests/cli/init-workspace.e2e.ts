import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { tempDir } from '../helpers/paths.ts'
import { createCase } from '../../packages/bizsim-pack/src/cockpit/new-case.ts'
import { bsim as runBsim } from '../helpers/run.ts'

function bsim(args: string[], env: Record<string, string | undefined> = {}) {
  return runBsim(args, { DSH_HOME: '', ...env })
}
function tmp() {
  return tempDir('bsim-init-')
}

test('init creates the run under <workspace>/runs with marker and gitignore', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const result = bsim(['init', '--workspace', ws, '--slug', 'first', '--bp', bp, '--type', 'quick_review', '--question', 'q'])
  assert.equal(result.status, 0, result.stderr)
  const run = path.join(ws, 'runs', 'case-first')
  assert.ok(fs.existsSync(path.join(run, 'state.json')))
  assert.equal(fs.readFileSync(path.join(ws, 'runs', '.gitignore'), 'utf8'), '*\n')
  assert.ok(fs.existsSync(path.join(ws, 'runs', '.bizsim.json')))
})

test('init refuses a taken slug and a missing workspace', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  assert.equal(bsim(['init', '--workspace', ws, '--slug', 'dup', '--bp', bp, '--type', 'quick_review']).status, 0)
  assert.notEqual(bsim(['init', '--workspace', ws, '--slug', 'dup', '--bp', bp, '--type', 'quick_review']).status, 0)
  assert.notEqual(bsim(['init', '--workspace', path.join(base, 'nope'), '--bp', bp, '--type', 'quick_review']).status, 0)
})

test('init refuses a workspace inside the DSH home', () => {
  const home = tmp()
  const ws = path.join(home, 'project')
  fs.mkdirSync(ws)
  const bp = path.join(home, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review'], { DSH_HOME: home })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /inside the DSH home/)
})

test('init refuses the default global DSH home when DSH_HOME is unset', () => {
  const fakeHome = tmp()
  const global = path.join(fakeHome, '.dsh')
  fs.mkdirSync(global, { recursive: true })
  const bp = path.join(fakeHome, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const refused = bsim(['init', '--workspace', global, '--bp', bp, '--type', 'quick_review'], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.notEqual(refused.status, 0)
  assert.match(refused.stderr, /inside the DSH home/)
  assert.ok(refused.stderr.includes(global), 'the refusal names the default home')
  assert.equal(fs.existsSync(path.join(global, 'runs')), false)

  const project = path.join(fakeHome, 'project')
  fs.mkdirSync(project)
  const allowed = bsim(['init', '--workspace', project, '--bp', bp, '--type', 'quick_review'], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(allowed.status, 0, allowed.stderr)
})

test('init refuses the default global home even when another DSH_HOME is configured', () => {
  const fakeHome = tmp()
  const configured = tmp()
  const global = path.join(fakeHome, '.dsh')
  fs.mkdirSync(global, { recursive: true })
  const bp = path.join(fakeHome, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const env = { HOME: fakeHome, DSH_HOME: configured, BSIM_HOME: '' }

  const refused = bsim(['init', '--workspace', global, '--bp', bp, '--type', 'quick_review'], env)
  assert.notEqual(refused.status, 0)
  assert.match(refused.stderr, /inside the DSH home/)
  assert.ok(refused.stderr.includes(global), 'the refusal names the default home')
  assert.equal(fs.existsSync(path.join(global, 'runs')), false)

  const insideConfigured = path.join(configured, 'project')
  fs.mkdirSync(insideConfigured)
  const custom = bsim(['init', '--workspace', insideConfigured, '--bp', bp, '--type', 'quick_review'], env)
  assert.notEqual(custom.status, 0)
  assert.match(custom.stderr, /inside the DSH home/)

  const project = path.join(fakeHome, 'project')
  fs.mkdirSync(project)
  const allowed = bsim(['init', '--workspace', project, '--bp', bp, '--type', 'quick_review'], env)
  assert.equal(allowed.status, 0, allowed.stderr)
})

test('the positional form is removed', () => {
  const base = tmp()
  const run = path.join(base, 'case-legacy')
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const result = bsim(['init', run, '--bp', bp, '--type', 'quick_review'])
  assert.equal(result.status, 2)
  // The removed positional is an unexpected argument first: `init` takes none.
  assert.match(result.stderr, /unexpected argument for bsim init|missing --workspace/)
  assert.equal(fs.existsSync(path.join(run, 'state.json')), false)
})

test('init refuses a run set and writes a nested run set nowhere', () => {
  const home = tmp()
  const project = path.join(home, 'project')
  const runSet = path.join(project, 'runs')
  fs.mkdirSync(path.join(runSet, 'case-a'), { recursive: true })
  fs.writeFileSync(path.join(runSet, 'case-a', 'state.json'), '{"run_id":"case-a"}')
  const bp = path.join(home, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')

  const result = bsim(['init', '--workspace', runSet, '--slug', 'probe', '--bp', bp, '--type', 'quick_review'], { DSH_HOME: home })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /is a run set, not a project directory/)
  assert.ok(result.stderr.includes(project), 'the refusal names the parent project')
  assert.equal(fs.existsSync(path.join(runSet, 'runs')), false, 'no nested run set is created')
})

test('a symlinked runs directory is refused before the first write', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  const outside = path.join(base, 'outside')
  fs.mkdirSync(ws)
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(ws, 'runs'), 'dir')
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')

  const result = bsim(['init', '--workspace', ws, '--slug', 'symlink-write', '--bp', bp, '--type', 'quick_review'])
  assert.notEqual(result.status, 0, 'a symlinked runs must be refused')
  assert.match(result.stderr, /symlinked runs/)
  assert.ok(result.stderr.includes(outside), 'the refusal names the link target')
  assert.deepEqual(fs.readdirSync(outside), [], 'nothing may be written through the link')
})

test('a dangling run-set bootstrap symlink is not followed', () => {
  const base = tmp()
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')

  const ws1 = path.join(base, 'p1')
  fs.mkdirSync(path.join(ws1, 'runs'), { recursive: true })
  const victim1 = path.join(base, 'victim-gitignore')
  fs.symlinkSync(victim1, path.join(ws1, 'runs', '.gitignore'))
  const first = bsim(['init', '--workspace', ws1, '--slug', 's1', '--bp', bp, '--type', 'quick_review'])
  assert.notEqual(first.status, 0, 'a symlinked bootstrap file is refused')
  assert.match(first.stderr, /symlink/i)
  assert.equal(fs.existsSync(victim1), false, 'nothing is created outside the workspace')

  const ws2 = path.join(base, 'p2')
  fs.mkdirSync(path.join(ws2, 'runs'), { recursive: true })
  const victim2 = path.join(base, 'victim-marker')
  fs.symlinkSync(victim2, path.join(ws2, 'runs', '.bizsim.json'))
  const second = bsim(['init', '--workspace', ws2, '--slug', 's2', '--bp', bp, '--type', 'quick_review'])
  assert.notEqual(second.status, 0, 'a symlinked marker is refused')
  assert.match(second.stderr, /symlink/i)
  assert.equal(fs.existsSync(victim2), false, 'nothing is created outside the workspace')
})

test('init keeps an existing bootstrap file and a second run rewrites neither', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  fs.mkdirSync(path.join(ws, 'runs'))
  const gitignore = path.join(ws, 'runs', '.gitignore')
  fs.writeFileSync(gitignore, 'custom\n')
  assert.equal(bsim(['init', '--workspace', ws, '--slug', 'first', '--bp', bp, '--type', 'quick_review']).status, 0)
  assert.equal(fs.readFileSync(gitignore, 'utf8'), 'custom\n', 'an existing regular file is kept')
  const marker = path.join(ws, 'runs', '.bizsim.json')
  const markerBefore = fs.readFileSync(marker, 'utf8')
  assert.equal(bsim(['init', '--workspace', ws, '--slug', 'second', '--bp', bp, '--type', 'quick_review']).status, 0)
  assert.equal(fs.readFileSync(gitignore, 'utf8'), 'custom\n', 'a second run does not rewrite it')
  assert.equal(fs.readFileSync(marker, 'utf8'), markerBefore, 'the marker is never rewritten')
})

test('init refuses structural --question without creating runs/ or .bizsim.json', () => {
  const base = tmp()
  const ws = path.join(base, 'fresh-project')
  fs.mkdirSync(ws)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# Test BP\n\nBody.\n')
  const refused = bsim([
    'init',
    '--workspace', ws,
    '--bp', bp,
    '--type', 'quick_review',
    '--question', '## Not a valid question',
  ])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /question would be read as structure/)
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'clean workspace must have no leftover runs/ dir')
})

test('a workspace inside an existing run bundle is refused by init, the cases/new route, and by import targets', () => {
  const base = tmp()
  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# Test BP\n\nBody.\n')
  assert.equal(bsim(['init', '--workspace', ws, '--slug', 'parent', '--bp', bp, '--type', 'quick_review']).status, 0)

  const parentCase = path.join(ws, 'runs', 'case-parent')
  const nestedWs = path.join(parentCase, 'work')
  fs.mkdirSync(nestedWs, { recursive: true })

  const initNested = bsim(['init', '--workspace', nestedWs, '--slug', 'child', '--bp', bp, '--type', 'quick_review'])
  assert.notEqual(initNested.status, 0, 'init inside an existing run bundle must be refused')
  assert.equal(fs.existsSync(path.join(nestedWs, 'runs')), false)

  assert.throws(
    () => createCase({ workspace: nestedWs, question: 'Nested case?', bpText: '# BP\n', runType: 'quick_review', language: 'zh' }),
    /inside an existing run bundle|run bundle/i,
  )

  const tarOut = path.join(base, 'parent.tar')
  assert.equal(bsim(['export', parentCase, '--out', tarOut]).status, 0)
  const importNested = bsim(['import', tarOut, path.join(nestedWs, 'imported')])
  assert.notEqual(importNested.status, 0, 'import inside an existing run bundle must be refused')
})

test('BSIM_CASES is refused before bsim init writes', () => {
  const base = tmp()
  const legacy = path.join(base, 'legacy-cases')
  fs.mkdirSync(legacy)
  const bp = path.join(base, 'bp.md')
  fs.writeFileSync(bp, '# bp\n')
  const env = { BSIM_CASES: legacy, BSIM_WORKSPACE: '', BSIM_HOME: '' }

  const ws = path.join(base, 'project')
  fs.mkdirSync(ws)
  const init = bsim(['init', '--workspace', ws, '--slug', 'legacy-env', '--bp', bp, '--type', 'quick_review'], env)
  assert.notEqual(init.status, 0, 'BSIM_CASES must refuse bsim init')
  assert.match(init.stderr, /BSIM_CASES was removed in 0\.3\.0/)
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'init wrote a run set under the removed BSIM_CASES')

  const ingestWs = path.join(base, 'ingest-project')
  fs.mkdirSync(ingestWs)
  const note = path.join(base, 'note.md')
  fs.writeFileSync(note, '# Note\n\nSome text.\n')
  const ingest = bsim(['ingest', note, '--workspace', ingestWs], env)
  assert.notEqual(ingest.status, 0, 'BSIM_CASES must refuse bsim ingest')
  assert.match(ingest.stderr, /BSIM_CASES was removed in 0\.3\.0/)
  assert.equal(fs.existsSync(path.join(ingestWs, 'runs')), false, 'ingest staged an inbox under the removed BSIM_CASES')

  const sourceWs = path.join(base, 'source-project')
  fs.mkdirSync(sourceWs)
  assert.equal(bsim(['init', '--workspace', sourceWs, '--slug', 'source', '--bp', bp, '--type', 'quick_review']).status, 0)
  const source = path.join(sourceWs, 'runs', 'case-source')
  const adoptWs = path.join(base, 'adopt-project')
  fs.mkdirSync(adoptWs)
  const adopt = bsim(['adopt', source, '--workspace', adoptWs, '--move'], env)
  assert.notEqual(adopt.status, 0, 'BSIM_CASES must refuse bsim adopt')
  assert.match(adopt.stderr, /BSIM_CASES was removed in 0\.3\.0/)
  assert.equal(fs.existsSync(source), true, 'adopt removed the source under the removed BSIM_CASES')
  assert.equal(fs.existsSync(path.join(adoptWs, 'runs')), false)

  const home = path.join(base, 'home')
  const setupWs = path.join(base, 'setup-project')
  fs.mkdirSync(setupWs)
  const setup = bsim(
    ['setup', '--home', home, '--workspace', setupWs, '--dsh', path.join(base, 'missing-dsh')],
    { ...env, DSH_HOME: home },
  )
  assert.notEqual(setup.status, 0, 'BSIM_CASES must refuse bsim setup')
  assert.match(setup.stderr, /BSIM_CASES was removed in 0\.3\.0/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
})

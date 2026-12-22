import { test } from 'vitest'
import { onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MAX_BP_BYTES, createCase } from '../../../packages/bizsim-pack/src/cockpit/new-case.ts'
import { runWithNewCaseReservation } from '../../../packages/bizsim-pack/src/lib/case-create.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

interface WorkspaceFixture {
  base: string
  workspace: string
  runs: string
}
import { Readable } from 'node:stream'
import { readQuestion } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { fileURLToPath } from 'node:url'
import { fileHashes } from '../../helpers/hash.ts'

const BP = '# BP\n\nA test business plan.\n'

function runsOf(workspace: string) {
  return path.join(workspace, 'runs')
}

/** One project workspace per test; no BSIM_CASES / recorded casesRoot reaches it. */
function withWorkspace(fn: (fixture: WorkspaceFixture) => unknown): unknown {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-case-'))
  const workspace = path.join(base, 'project')
  fs.mkdirSync(workspace)
  const previous = {
    BSIM_CASES: process.env.BSIM_CASES,
    BSIM_HOME: process.env.BSIM_HOME,
    DSH_HOME: process.env.DSH_HOME,
  }
  delete process.env.BSIM_CASES
  delete process.env.BSIM_HOME
  delete process.env.DSH_HOME
  try {
    return fn({ base, workspace, runs: runsOf(workspace) })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key)
      else process.env[key] = value
    }
    fs.rmSync(base, { recursive: true, force: true })
  }
}

test('createCase initializes one case under the workspace runs/ directory', () => withWorkspace(({ workspace, runs }) => {
  const result = createCase({ question: 'Should we enter DACH?', slug: 'alpha', bpText: BP, workspace })
  assert.equal(result.casePath, path.join(fs.realpathSync.native(runs), 'case-alpha'))
  assert.equal(path.basename(result.casePath), 'case-alpha')
  assert.ok(fs.existsSync(path.join(result.casePath, 'state.json')))
  assert.ok(fs.existsSync(path.join(result.casePath, 'RUN_RECORD.md')))
  assert.ok(fs.existsSync(path.join(result.casePath, 'input/BP.md')))
  const state = JSON.parse(fs.readFileSync(path.join(result.casePath, 'state.json'), 'utf8')) as { phase?: string; run_type?: string; language?: string }
  assert.equal(state.phase, 'intake')
  assert.equal(state.run_type, 'decision_review')
}))

test('createCase forwards the submitted question to the run initializer', () => withWorkspace(({ workspace }) => {
  const question = 'Should we enter DACH?'
  const result = createCase({ question, slug: 'handoff', bpText: BP, workspace })
  const runFile = path.join(result.casePath, 'RUN.md')
  assert.ok(fs.readFileSync(runFile, 'utf8').includes(question), 'the submitted question must reach RUN.md')
  // The question stays pending until an explicit H0 confirm (protocol owner).
  assert.equal(readQuestion(result.casePath), '(H0 pending)')
}))

test('createCase refuses a taken slug and does not touch the existing case', () => withWorkspace(({ workspace }) => {
  const first = createCase({ question: 'Q1?', slug: 'beta', bpText: BP, workspace })
  const before = fileHashes(first.casePath)
  assert.throws(() => createCase({ question: 'Q2?', slug: 'beta', bpText: BP, workspace }), /already exists/)
  assert.deepEqual(fileHashes(first.casePath), before)
}))

test('createCase refuses a missing workspace, bad slug, and oversized BP', () => withWorkspace(({ workspace }) => {
  assert.throws(() => createCase({ question: 'Q?', slug: 'gamma', bpText: BP }), /workspace is required/)
  assert.throws(() => createCase({ question: 'Q?', slug: 'gamma', bpText: BP, workspace: '  ' }), /workspace is required/)
  assert.throws(() => createCase({ question: 'Q?', slug: 'Bad Slug', bpText: BP, workspace }), /slug/)
  assert.throws(() => createCase({ question: 'Q?', slug: 'delta', bpText: '', workspace }), /BP text/)
  assert.throws(() => createCase({ question: 'Q?', slug: 'delta', bpText: 'x'.repeat(MAX_BP_BYTES + 1), workspace }), /larger/)
}))


test('createCase refuses a run set passed as the workspace', () => withWorkspace(({ workspace, runs }) => {
  // The run set itself is not a workspace: writing here would nest runs/runs.
  fs.mkdirSync(path.join(runs, 'case-a'), { recursive: true })
  fs.writeFileSync(path.join(runs, 'case-a', 'state.json'), '{"run_id":"case-a"}')
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'nested', bpText: BP, workspace: runs }),
    /is a run set, not a project directory/,
  )
  assert.equal(fs.existsSync(path.join(runs, 'runs')), false, 'no nested run set is created')
  assert.ok(workspace, 'the fixture still owns the project directory')
}))

test('a live claim marker rejects a second creator before init', () => withWorkspace(({ workspace, runs }) => {
  fs.mkdirSync(runs, { recursive: true })
  fs.writeFileSync(path.join(runs, '.new-live.claim'), `${process.pid}\n`)
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'live', bpText: BP, workspace }),
    /already exists/,
  )
}))

test('a dead claim marker is reclaimed and a malformed marker is harmless', () => withWorkspace(({ workspace, runs }) => {
  fs.mkdirSync(runs, { recursive: true })
  fs.writeFileSync(path.join(runs, '.new-dead.claim'), '999999\n')
  const dead = createCase({ question: 'Q?', slug: 'dead', bpText: BP, workspace })
  assert.ok(fs.existsSync(path.join(dead.casePath, 'state.json')))
  fs.writeFileSync(path.join(runs, '.new-malformed.claim'), 'not-a-pid\n')
  const malformed = createCase({ question: 'Q?', slug: 'malformed', bpText: BP, workspace })
  assert.ok(fs.existsSync(path.join(malformed.casePath, 'state.json')))
}))

test('createCase reclaims an empty stale reservation but never a committed case', () => withWorkspace(({ workspace, runs }) => {
  // A dead process leaves an empty reservation: no state.json, no files.
  const stale = path.join(runs, 'case-stale')
  fs.mkdirSync(stale, { recursive: true })
  const reclaimed = createCase({ question: 'Q?', slug: 'stale', bpText: BP, workspace })
  assert.ok(fs.existsSync(path.join(reclaimed.casePath, 'state.json')))

  // A committed case (state.json present) is never reclaimed.
  const committed = createCase({ question: 'Q?', slug: 'taken', bpText: BP, workspace })
  const before = fileHashes(committed.casePath)
  assert.throws(() => createCase({ question: 'Q?', slug: 'taken', bpText: BP, workspace }), /already exists/)
  assert.deepEqual(fileHashes(committed.casePath), before)
}))

test('a failed create removes only its own empty reservation', () => withWorkspace(({ workspace, runs }) => {
  const committed = createCase({ question: 'Q?', slug: 'winner', bpText: BP, workspace })
  const before = fileHashes(committed.casePath)
  // A committed case is rejected at the claim step; no initRun ever runs.
  assert.throws(() => createCase({ question: 'Q?', slug: 'winner', bpText: BP, workspace }), /already exists/)
  assert.deepEqual(fileHashes(committed.casePath), before, 'a failed attempt must not touch the committed case')

  const failingInit = () => { throw new Error('injected init failure') }
  // On a reclaimed stale reservation: failure leaves the name empty again.
  fs.mkdirSync(path.join(runs, 'case-stale-fail'))
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'stale-fail', bpText: BP, workspace }, { initRun: failingInit }),
    /injected init failure/,
  )
  assert.equal(fs.existsSync(path.join(runs, 'case-stale-fail')), false, 'a failed reclaim leaves no partial directory')

  // On a fresh name: failure leaves no partial directory.
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'fresh-fail', bpText: BP, workspace }, { initRun: failingInit }),
    /injected init failure/,
  )
  assert.equal(fs.existsSync(path.join(runs, 'case-fresh-fail')), false)
}))

test('a refused create leaves a fresh workspace without runs', async () => withWorkspaceAsync(async ({ workspace }) => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({
    workspace,
    question: 'two\nlines',
    bpText: BP,
    runType: 'quick_review',
    slug: 'badq',
  })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 400, sink.out)
  assert.match((JSON.parse(sink.out) as { error?: string }).error ?? '', /single line/)
  assert.equal(fs.existsSync(path.join(workspace, 'runs')), false, 'a refused create left a run set behind')
  assert.deepEqual(fs.readdirSync(workspace), [])
}))

test('a refused duplicate leaves no claim marker', () => withWorkspace(({ workspace, runs }) => {
  const first = createCase({ question: 'Q?', slug: 'dup-claim', bpText: BP, workspace })
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'dup-claim', bpText: BP, workspace }),
    /already exists/,
  )
  assert.deepEqual(
    fs.readdirSync(runs).filter(name => name.endsWith('.claim')),
    [],
    'a refused duplicate left its claim marker behind',
  )
  // The stale marker used to reject every later create for the same slug in
  // this host process; removing the committed case must free the name.
  fs.rmSync(first.casePath, { recursive: true, force: true })
  const again = createCase({ question: 'Q?', slug: 'dup-claim', bpText: BP, workspace })
  assert.ok(fs.existsSync(path.join(again.casePath, 'state.json')))
}))

test('two concurrent same-slug creates produce exactly one committed case', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-case-race-'))
  const workspace = path.join(base, 'project')
  fs.mkdirSync(workspace)
  const runs = runsOf(workspace)
  const previous = {
    BSIM_CASES: process.env.BSIM_CASES,
    BSIM_HOME: process.env.BSIM_HOME,
    DSH_HOME: process.env.DSH_HOME,
  }
  delete process.env.BSIM_CASES
  delete process.env.BSIM_HOME
  delete process.env.DSH_HOME
  try {
    const { spawn } = await import('node:child_process')
    const cliPath = fileURLToPath(new URL('../../../packages/bizsim-pack/src/cockpit/new-case.ts', import.meta.url))
    const childScript = `(async () => {
      const { createCase } = await import(${JSON.stringify(cliPath)});
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        const result = createCase({ question: 'Q?', slug: 'race', bpText: ${JSON.stringify(BP)}, workspace: ${JSON.stringify(workspace)} });
        console.log(JSON.stringify({ ok: true, path: result.casePath }));
      } catch (error) {
        console.log(JSON.stringify({ ok: false, message: error.message }));
      }
    })()`
    const children = [0, 1].map(() => spawn(process.execPath, ['--input-type=module', '-e', childScript]))
    const outputs = await Promise.all(children.map(child => new Promise<string>((resolve, reject) => {
      let out = ''
      child.stdout.on('data', (chunk) => { out += String(chunk) })
      child.on('close', (code) =>{
        if (code === 0) resolve(out.trim())
        else reject(new Error(`child exited ${code}`))
      })
    })))
    const results = outputs.map(line => JSON.parse(line.split('\n').at(-1) ?? '') as { ok?: boolean; message?: string })
    const winners = results.filter(entry => entry.ok)
    assert.equal(winners.length, 1, `exactly one create succeeds: ${JSON.stringify(results)}`)
    assert.equal(results.filter(entry => /already exists/.test(entry.message ?? '')).length, 1)
    const caseDir = path.join(runs, 'case-race')
    assert.ok(fs.existsSync(path.join(caseDir, 'state.json')))
    // `.new-<slug>.claim` is a shared, harmless marker; only staging
    // directories are residue. Filtering the prefix alone counted the marker
    // and made this test flaky under load (2026-11-03 sweep).
    const residue = fs.readdirSync(runs)
      .filter(name => name.startsWith('.new-'))
      .filter(name => fs.statSync(path.join(runs, name)).isDirectory())
    assert.deepEqual(residue, [], 'no staging directory residue')
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key)
      else process.env[key] = value
    }
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('the new-case route reports the case as pending session link', async () => withWorkspaceAsync(async ({ workspace, runs }) => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({ question: 'Q?', slug: 'route-pending', bpText: BP, workspace })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 201, sink.out)
  const payload = JSON.parse(sink.out) as { session?: string; casePath?: string; language?: string }
  assert.equal(payload.session, 'pending')
  assert.equal(payload.casePath, path.join(fs.realpathSync.native(runs), 'case-route-pending'))
  assert.ok(fs.existsSync(path.join(payload.casePath, 'state.json')))
}))

test('the new-case route refuses a request without a workspace', async () => withWorkspaceAsync(async () => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({ question: 'Q?', slug: 'route-no-workspace', bpText: BP })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 400, sink.out)
  assert.match((JSON.parse(sink.out) as { error?: string }).error ?? '', /workspace is required/)
}))

async function withWorkspaceAsync(fn: (fixture: WorkspaceFixture) => unknown): Promise<unknown> {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-route-'))
  const workspace = path.join(base, 'project')
  fs.mkdirSync(workspace)
  const previous = {
    BSIM_CASES: process.env.BSIM_CASES,
    BSIM_HOME: process.env.BSIM_HOME,
    DSH_HOME: process.env.DSH_HOME,
  }
  delete process.env.BSIM_CASES
  delete process.env.BSIM_HOME
  delete process.env.DSH_HOME
  return Promise.resolve()
    .then(() => fn({ base, workspace, runs: runsOf(workspace) }))
    .finally(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) Reflect.deleteProperty(process.env, key)
        else process.env[key] = value
      }
      fs.rmSync(base, { recursive: true, force: true })
    })
}

test('createCase writes under a named workspace and refuses one inside the home', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-newcase-ws-'))
  onTestFinished(() =>{  fs.rmSync(base, { recursive: true, force: true }) })
  const workspace = path.join(base, 'project')
  fs.mkdirSync(workspace)
  const created = createCase({ question: 'Q?', slug: 'ws-one', bpText: BP, workspace })
  assert.equal(path.dirname(path.dirname(created.casePath)), fs.realpathSync(workspace))
  assert.ok(fs.existsSync(path.join(workspace, 'runs', '.gitignore')))
  const home = path.join(base, 'home')
  const inside = path.join(home, 'project')
  fs.mkdirSync(inside, { recursive: true })
  const previous = { BSIM_HOME: process.env.BSIM_HOME, DSH_HOME: process.env.DSH_HOME }
  process.env.BSIM_HOME = home
  delete process.env.DSH_HOME
  try {
    assert.throws(() => createCase({ question: 'Q?', slug: 'ws-two', bpText: BP, workspace: inside }), /inside the DSH home/)
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key)
      else process.env[key] = value
    }
  }
})

test('createCase records zh by default, accepts en, and rejects an unknown language', () => withWorkspace(({ workspace, runs }) => {
  const zh = createCase({ question: 'Q?', slug: 'zh-case', bpText: BP, workspace })
  assert.equal((JSON.parse(fs.readFileSync(path.join(zh.casePath, 'state.json'), 'utf8')) as { language?: string }).language, 'zh')
  const en = createCase({ question: 'Q?', slug: 'en-case', bpText: BP, language: 'en', workspace })
  assert.equal((JSON.parse(fs.readFileSync(path.join(en.casePath, 'state.json'), 'utf8')) as { language?: string }).language, 'en')
  assert.throws(() => createCase({ question: 'Q?', slug: 'fr-case', bpText: BP, language: 'fr', workspace }), /invalid language/)
  assert.equal(fs.existsSync(path.join(runs, 'case-fr-case')), false, 'a rejected language creates no case')
}))

test('the new-case route records the submitted English language', async () => withWorkspaceAsync(async ({ workspace }) => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({ question: 'Q?', slug: 'route-en', bpText: BP, language: 'en', workspace })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 201, sink.out)
  const payload = JSON.parse(sink.out) as { casePath?: string }
  assert.equal((JSON.parse(fs.readFileSync(path.join(payload.casePath ?? '', 'state.json'), 'utf8')) as { language?: string }).language, 'en')
}))

test('the new-case route rejects an unknown language without creating a case', async () => withWorkspaceAsync(async ({ workspace, runs }) => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({ question: 'Q?', slug: 'route-fr', bpText: BP, language: 'fr', workspace })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 400, sink.out)
  assert.match((JSON.parse(sink.out) as { error?: string }).error ?? '', /invalid language/)
  assert.equal(fs.existsSync(path.join(runs, 'case-route-fr')), false)
}))

test('createCase follows the recorded interface locale when no language is passed', () => withWorkspace(({ workspace }) => {
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  fs.writeFileSync(path.join(workspace, 'runs', '_run-settings.json'), `${JSON.stringify({ v: 1, locale: 'en' })}\n`)

  const followed = createCase({ question: 'Q?', slug: 'ui-en', bpText: BP, workspace })
  const followedState = JSON.parse(fs.readFileSync(path.join(followed.casePath, 'state.json'), 'utf8')) as { language?: string }
  assert.equal(followedState.language, 'en')
  assert.match(
    fs.readFileSync(path.join(followed.casePath, 'logs/checks.md'), 'utf8'),
    /language=en language_source=settings/,
  )

  const explicit = createCase({ question: 'Q?', slug: 'ui-zh', bpText: BP, language: 'zh', workspace })
  assert.equal((JSON.parse(fs.readFileSync(path.join(explicit.casePath, 'state.json'), 'utf8')) as { language?: string }).language, 'zh')
  assert.match(
    fs.readFileSync(path.join(explicit.casePath, 'logs/checks.md'), 'utf8'),
    /language=zh language_source=explicit/,
  )
}))

test('createCase refuses a symlinked runs and writes nothing through it', () => withWorkspace(({ base, workspace }) => {
  const outside = path.join(base, 'outside')
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(workspace, 'runs'), 'dir')
  assert.throws(
    () => createCase({ question: 'Q?', slug: 'link', bpText: BP, workspace }),
    /symlinked runs/,
  )
  assert.deepEqual(fs.readdirSync(outside), [], 'a case was created through the symlinked runs')
}))

test('cases/new does not write through a symlinked runs', () => withWorkspaceAsync(async ({ base, workspace }) => {
  const outside = path.join(base, 'outside')
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(workspace, 'runs'), 'dir')
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const handler = routes.get('/bizsim/cases/new')!
  const sink = { status: 0, out: '' }
  const req = Object.assign(Readable.from([JSON.stringify({ question: 'Q?', slug: 'route-link', bpText: BP, workspace })]), { method: 'POST' })
  const res: CockpitRouteResponse = {
    writeHead: (status: number) => { sink.status = status },
    end: (text = '') => { sink.out = text },
  }
  await handler(req, res)
  assert.equal(sink.status, 400, sink.out)
  assert.match((JSON.parse(sink.out) as { error?: string }).error ?? '', /symlinked runs/)
  assert.deepEqual(fs.readdirSync(outside), [], 'the route wrote a case through the link')
}))

// BUG-1013 regression (item 2: symlinked empty dir; item 1 deferred per pinned test at line 149)
test('runWithNewCaseReservation refuses symlinked empty dir before create()', () => withWorkspace(({ base, runs }) => {
  fs.mkdirSync(runs, { recursive: true })
  const extEmpty = path.join(base, 'ext-empty')
  fs.mkdirSync(extEmpty)
  const symDir = path.join(runs, 'case-sym')
  fs.symlinkSync(extEmpty, symDir, 'dir')
  let enteredCreate = false
  assert.throws(
    () => runWithNewCaseReservation(runs, 'sym', BP, () => { enteredCreate = true }),
    /symlink/i,
  )
  assert.equal(enteredCreate, false, 'must refuse symlinked empty runDir before calling create()')
  assert.equal(fs.lstatSync(symDir).isSymbolicLink(), true, 'refused symlink must remain untouched')
  assert.equal(fs.existsSync(extEmpty), true, 'symlink target must remain untouched')
}))

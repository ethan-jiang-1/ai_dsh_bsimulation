import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { packageJsonScriptsOnly, selectPrePushPlan } from '../../../tools/dev/pre-push.ts'

const names = (plan: ReturnType<typeof selectPrePushPlan>): string[] =>
  plan.commands.map(command => command.join(' '))

test('an empty change set only runs the fast gate', () => {
  const plan = selectPrePushPlan([])
  assert.equal(plan.profile, 'empty')
  assert.deepEqual(names(plan), ['verify:fast'])
})

test('docs and contract prose run fast + the spec contracts', () => {
  const plan = selectPrePushPlan(['README.md', 'docs/engineering/dev-loop.md'])
  assert.equal(plan.profile, 'docs')
  assert.deepEqual(names(plan), ['verify:fast', 'test:docs'])
  assert.equal(plan.page, false)
})

test('checks/tooling run fast + the checks lane; mixed docs add the spec contracts', () => {
  const checksOnly = selectPrePushPlan(['checks/gates/surface.ts', 'tools/dev/require-node.ts', 'probes/analyze/surface-audit.ts'])
  assert.equal(checksOnly.profile, 'checks')
  assert.deepEqual(names(checksOnly), ['verify:fast', 'test:checks'])

  const mixed = selectPrePushPlan(['checks/gates/surface.ts', 'AGENTS.md'])
  assert.equal(mixed.profile, 'checks')
  assert.deepEqual(names(mixed), ['verify:fast', 'test:checks', 'test:docs'])
})

test('governance cards and openspec contracts run checks plus docs, not the docs-only lane', () => {
  for (const path of ['_backlog/issues/x.md', 'openspec/specs/x/spec.md']) {
    const plan = selectPrePushPlan([path])
    assert.equal(plan.profile, 'checks', path)
    assert.deepEqual(names(plan), ['verify:fast', 'test:checks', 'test:docs'])
  }
})

test('test-only changes run the full test runner without coverage or mutants', () => {
  const plan = selectPrePushPlan(['tests/contracts/docs-truth.spec.ts', 'snapshots/session/lead-short/session.v4.jsonl'])
  assert.equal(plan.profile, 'tests')
  assert.deepEqual(names(plan), ['verify:fast', 'test'])
})

test('pack source runs fast local proof and adds the page probe only for UI paths', () => {
  const source = selectPrePushPlan(['packages/bizsim-pack/src/lib/state.ts'])
  assert.equal(source.profile, 'pack')
  assert.deepEqual(names(source), ['verify --strict-warnings', 'test:spec', 'test:client:whole'])
  assert.equal(source.page, false)

  const ui = selectPrePushPlan(['packages/bizsim-pack/src/client/registration.tsx'])
  assert.equal(ui.profile, 'pack')
  assert.equal(ui.page, true)
})

test('a scripts-only root package.json change runs checks; any contract change stays full local proof', () => {
  const scripts = selectPrePushPlan(['package.json'], { packageJsonScriptsOnly: true })
  assert.equal(scripts.profile, 'checks')
  assert.deepEqual(names(scripts), ['verify:fast', 'test:checks'])

  const mixed = selectPrePushPlan(['package.json', 'README.md'], { packageJsonScriptsOnly: true })
  assert.equal(mixed.profile, 'checks')
  assert.deepEqual(names(mixed), ['verify:fast', 'test:checks', 'test:docs'])

  for (const options of [undefined, { packageJsonScriptsOnly: false }]) {
    const full = selectPrePushPlan(['package.json'], options)
    assert.equal(full.profile, 'full')
    assert.deepEqual(names(full), ['verify --strict-warnings', 'test:spec', 'test:checks', 'test:client:whole'])
  }
})

test('packageJsonScriptsOnly distinguishes scripts from contract fields on a real git history', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pre-push-'))
  const git = (args: string[]): void => {
    const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
      cwd: tmp,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
  }
  const write = (body: Record<string, unknown>): void => {
    fs.writeFileSync(path.join(tmp, 'package.json'), `${JSON.stringify(body, null, 2)}\n`)
  }
  try {
    git(['init'])
    write({ name: 'x', version: '0.0.0', scripts: { a: 'true' } })
    git(['add', 'package.json'])
    git(['commit', '-m', 'one'])
    write({ name: 'x', version: '0.0.0', scripts: { a: 'true', b: 'true' } })
    git(['commit', '-am', 'scripts'])
    assert.equal(packageJsonScriptsOnly('HEAD~1', tmp), true)

    write({ name: 'x', version: '0.0.1', scripts: { a: 'true', b: 'true' } })
    git(['commit', '-am', 'version'])
    assert.equal(packageJsonScriptsOnly('HEAD~1', tmp), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('build, vendor, lock, and unknown paths fail safe to the full local proof', () => {
  for (const path of [
    'package.json',
    'pnpm-lock.yaml',
    'vendor/MANIFEST.json',
    '_dist/安装手册.md',
    'tools/build/pack.ts',
    'vitest.config.ts',
    'checks/mutants/run.ts',
    'checks/quality/coverage-gate.ts',
    'unknown-root/file.txt',
  ]) {
    const plan = selectPrePushPlan([path])
    assert.equal(plan.profile, 'full', path)
    assert.deepEqual(names(plan), ['verify --strict-warnings', 'test:spec', 'test:checks', 'test:client:whole'])
  }
})

test('release/quality judge surface and CI wiring run the full gate without the pack matrix', () => {
  // `test:coverage` and `test:mutants` measure `packages/bizsim-pack/**` only, and
  // `test:client:whole` assembles the client bundle, so none of the three observes
  // a change under `checks/`, `tools/`, or `.github/`. The release lane keeps what
  // does observe them: every gate (`pack-artifact` and `pack-install` included)
  // plus the checks-lane policy suites.
  for (const path of [
    '.github/workflows/release-canary.yml',
    'checks/release/artifact.ts',
    'checks/release/artifact-manifest.json',
    'checks/quality/coverage-baseline.json',
    'checks/mutants/baseline.json',
    'tools/release/export-dist.ts',
  ]) {
    const plan = selectPrePushPlan([path])
    assert.equal(plan.profile, 'release', path)
    assert.deepEqual(names(plan), ['verify --strict-warnings', 'test:checks'], path)
  }
})

test('a recorded baseline no longer costs the whole local matrix', () => {
  // Recording a mutation or coverage baseline is a housekeeping commit: the
  // ratchet it moves is enforced by `baseline-guard` inside `verify --strict-warnings`,
  // so the release lane still proves it. What it no longer pays for is coverage
  // and mutation runs that cannot see `checks/`.
  const plan = selectPrePushPlan(['checks/mutants/baseline.json'])
  assert.equal(plan.profile, 'release')
  assert.ok(!names(plan).includes('test:mutants'), 'recording a baseline must not re-run the mutation suite')
  assert.ok(!names(plan).includes('test:coverage'))
})

test('a pack change stays under the fast local push lane unless fullMatrix is requested', () => {
  const plan = selectPrePushPlan(['packages/bizsim-pack/src/lib/document.ts'])
  assert.equal(plan.profile, 'pack')
  assert.deepEqual(names(plan), ['verify --strict-warnings', 'test:spec', 'test:client:whole'])

  const fullMatrix = selectPrePushPlan(['packages/bizsim-pack/src/lib/document.ts'], { fullMatrix: true })
  assert.equal(fullMatrix.profile, 'full')
  assert.deepEqual(names(fullMatrix), ['verify --strict-warnings', 'test:coverage', 'test:mutants', 'test:client:whole', 'test:page'])
  assert.equal(fullMatrix.page, false, 'test:page is an explicit matrix command so appending it again would double-run Chrome')
})

test('the local full matrix runs the DOM replay CI runs, even for a non-UI path', () => {
  const plan = selectPrePushPlan(['packages/bizsim-pack/src/lib/document.ts'], { fullMatrix: true })
  assert.ok(names(plan).includes('test:page'))
  const workflow = fs.readFileSync(new URL('../../../.github/workflows/release-canary.yml', import.meta.url), 'utf8')
  assert.match(workflow, /probes\/e2e\/dom-replay\.ts/, 'CI must still run the same DOM replay the local full matrix names')
})

test('a scaffold template move replays the recorded-session oracles', () => {
  // `bsim init` copies `scaffold/templates/**` into each case, and a recorded
  // session scenario commits that harvested tree as its `workspace.expected/`
  // oracle — a byte-for-byte copy. Editing a template therefore invalidates an
  // oracle the edit does not name, and `verify` + `test:spec` never observe it,
  // so the pack lane adds the evidence lane that replays those oracles.
  const plan = selectPrePushPlan(['packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md'])
  assert.equal(plan.profile, 'pack')
  assert.ok(names(plan).includes('test:evidence'), 'the scaffold lane must replay the oracles it just invalidated')
})

test('an ordinary pack source change still skips the evidence lane', () => {
  const plan = selectPrePushPlan(['packages/bizsim-pack/src/lib/gates/pev.ts'])
  assert.equal(plan.profile, 'pack')
  assert.ok(!names(plan).includes('test:evidence'))
})

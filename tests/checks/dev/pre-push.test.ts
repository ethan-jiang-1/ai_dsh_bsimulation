import { test } from 'vitest'
import assert from 'node:assert/strict'
import { selectPrePushPlan } from '../../../tools/dev/pre-push.ts'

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

test('pack source keeps the full local matrix and adds the page probe only for UI paths', () => {
  const source = selectPrePushPlan(['packages/bizsim-pack/src/lib/state.ts'])
  assert.equal(source.profile, 'pack')
  assert.deepEqual(names(source), ['verify --strict-warnings', 'test:coverage', 'test:mutants', 'test:client:whole'])
  assert.equal(source.page, false)

  const ui = selectPrePushPlan(['packages/bizsim-pack/src/client/registration.tsx'])
  assert.equal(ui.profile, 'pack')
  assert.equal(ui.page, true)
})

test('build, release, vendor, lock, and unknown paths fail safe to the full matrix', () => {
  for (const path of [
    'package.json',
    'pnpm-lock.yaml',
    '.github/workflows/release-canary.yml',
    'vendor/MANIFEST.json',
    '_dist/安装手册.md',
    'checks/release/artifact.ts',
    'tools/release/export-dist.ts',
    'unknown-root/file.txt',
  ]) {
    const plan = selectPrePushPlan([path])
    assert.equal(plan.profile, 'full', path)
    assert.deepEqual(names(plan), ['verify --strict-warnings', 'test:coverage', 'test:mutants', 'test:client:whole'])
  }
})

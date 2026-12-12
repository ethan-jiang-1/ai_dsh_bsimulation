import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.ts'
import os from 'node:os'
import path from 'node:path'
import { formatBootstrapPlan, readBootstrapState, selectBootstrapSteps } from '../../../tools/dev/bootstrap.ts'

const plan = (state: Parameters<typeof selectBootstrapSteps>[0]): string[] =>
  selectBootstrapSteps(state).map(step => `${step.label}:${step.command.join(' ')}`)

const warm = { submodule: true, vendorDeps: true, nodeModules: true, packLib: true, vendorWeb: true }

test('a cold clone inits the submodule, installs vendored deps first, then the rest', () => {
  assert.deepEqual(
    plan({ submodule: false, vendorDeps: false, nodeModules: false, packLib: false, vendorWeb: false }),
    [
      'init the DSH submodule:git submodule update --init --recursive',
      'install vendored DSH dependencies:pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore',
      'install dependencies:pnpm install --frozen-lockfile --store-dir=.pnpm-store',
      'build the pack:pnpm build:pack',
      'build the vendored DSH:pnpm vendor:build',
      'fast repository gates:pnpm verify:fast',
    ],
  )
})

test('a warm tree only runs the fast gates', () => {
  assert.deepEqual(plan(warm), ['fast repository gates:pnpm verify:fast'])
})

test('a missing submodule is repaired before any install step', () => {
  assert.deepEqual(plan({ ...warm, submodule: false, vendorDeps: false }), [
    'init the DSH submodule:git submodule update --init --recursive',
    'install vendored DSH dependencies:pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore',
    'fast repository gates:pnpm verify:fast',
  ])
})

test('missing vendored dependencies install before the root workspace', () => {
  assert.deepEqual(plan({ ...warm, nodeModules: false, vendorDeps: false }), [
    'install vendored DSH dependencies:pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore',
    'install dependencies:pnpm install --frozen-lockfile --store-dir=.pnpm-store',
    'fast repository gates:pnpm verify:fast',
  ])
})

test('a missing pack build is repaired without reinstalling dependencies', () => {
  assert.deepEqual(plan({ ...warm, packLib: false }), [
    'build the pack:pnpm build:pack',
    'fast repository gates:pnpm verify:fast',
  ])
})

test('a missing vendor Web build is repaired in order', () => {
  assert.deepEqual(plan({ ...warm, vendorWeb: false }), [
    'build the vendored DSH:pnpm vendor:build',
    'fast repository gates:pnpm verify:fast',
  ])
})

test('readBootstrapState treats the submodule slot as missing until the host tree is checked out', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bootstrap-'))
  try {
    assert.equal(readBootstrapState(root).submodule, false)
    fs.mkdirSync(path.join(root, 'vendor/dsh/packages'), { recursive: true })
    const state = readBootstrapState(root)
    assert.equal(state.submodule, true)
    assert.equal(state.vendorDeps, false)
    assert.equal(state.nodeModules, false)
    assert.equal(state.packLib, false)
    assert.equal(state.vendorWeb, false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the bootstrap package script runs before dependencies exist', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
  assert.equal(pkg.scripts.bootstrap, 'node tools/dev/bootstrap.ts', 'bootstrap must not need tsx from node_modules on a cold clone')
})

test('the vendored install carries CI=true so a non-interactive install cannot prompt', () => {
  const steps = selectBootstrapSteps({ submodule: true, vendorDeps: false, nodeModules: true, packLib: true, vendorWeb: true })
  const step = steps.find(entry => entry.label === 'install vendored DSH dependencies')
  assert.deepEqual(step?.env, { CI: 'true' })
  assert.match(formatBootstrapPlan(steps, { check: true }).join('\n'), /CI=true pnpm --dir vendor\/dsh install/)
})

test('the documented entry runs under node without the pack toolchain', () => {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'tools/dev/bootstrap.ts'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60_000,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /verify:fast/)
})

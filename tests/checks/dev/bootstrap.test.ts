import { test } from 'vitest'
import assert from 'node:assert/strict'
import { selectBootstrapSteps } from '../../../tools/dev/bootstrap.ts'

const plan = (state: Parameters<typeof selectBootstrapSteps>[0]): string[] =>
  selectBootstrapSteps(state).map(step => `${step.label}:${step.command.join(' ')}`)

test('a fresh tree installs, builds the pack, builds the vendor Web, then runs the fast gates', () => {
  assert.deepEqual(plan({ nodeModules: false, packLib: false, vendorWeb: false }), [
    'install dependencies:install --frozen-lockfile --store-dir=.pnpm-store',
    'build the pack:build:pack',
    'build the vendored DSH:vendor:build',
    'fast repository gates:verify:fast',
  ])
})

test('a warm tree only runs the fast gates', () => {
  assert.deepEqual(plan({ nodeModules: true, packLib: true, vendorWeb: true }), [
    'fast repository gates:verify:fast',
  ])
})

test('a missing pack build is repaired without reinstalling dependencies', () => {
  assert.deepEqual(plan({ nodeModules: true, packLib: false, vendorWeb: true }), [
    'build the pack:build:pack',
    'fast repository gates:verify:fast',
  ])
})

test('a missing vendor Web build is repaired in order', () => {
  assert.deepEqual(plan({ nodeModules: true, packLib: true, vendorWeb: false }), [
    'build the vendored DSH:vendor:build',
    'fast repository gates:verify:fast',
  ])
})

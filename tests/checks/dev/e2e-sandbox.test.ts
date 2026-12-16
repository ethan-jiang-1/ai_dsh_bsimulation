import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { e2eSandboxMarkerProblem, e2eSandboxPaths, ensureE2eSandbox } from '../../../tools/dev/lib/e2e-sandbox.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

test('the E2E sandbox owns one home, workspace, fixture set, state file, and marker', () => {
  const root = tempRoot()
  const paths = e2eSandboxPaths(root)
  assert.equal(paths.root, path.join(root, 'runtime/workspaces/e2e-sandbox'))
  assert.equal(path.dirname(paths.home), paths.root)
  assert.equal(path.dirname(paths.workspace), paths.root)
  assert.equal(path.dirname(paths.fixtures), paths.root)
  assert.notEqual(paths.workspace, paths.home)
  assert.equal(e2eSandboxMarkerProblem(root), 'missing .bsim-e2e.json')
})

test('ensureE2eSandbox creates the marker and directories idempotently', () => {
  const root = tempRoot()
  const first = ensureE2eSandbox(root)
  const second = ensureE2eSandbox(root)
  assert.deepEqual(second, first)
  assert.equal(fs.existsSync(first.marker), true)
  assert.equal(fs.existsSync(first.workspace), true)
  assert.equal(fs.existsSync(first.fixtures), true)
  assert.equal(fs.existsSync(first.home), true)
  assert.equal(e2eSandboxMarkerProblem(root), null)
  const marker = JSON.parse(fs.readFileSync(first.marker, 'utf8')) as { kind: string; schema: number }
  assert.equal(marker.kind, 'bizsim-e2e-sandbox')
  assert.equal(marker.schema, 1)
})

test('ensureE2eSandbox refuses to adopt a foreign marker', () => {
  const root = tempRoot()
  const paths = e2eSandboxPaths(root)
  write(root, 'runtime/workspaces/e2e-sandbox/.bsim-e2e.json', JSON.stringify({ schema: 1, kind: 'something-else' }))
  assert.match(e2eSandboxMarkerProblem(root) ?? '', /not a bizsim-e2e-sandbox marker/)
  assert.throws(() => ensureE2eSandbox(root), /not a bizsim-e2e-sandbox marker/)
  assert.equal(fs.existsSync(paths.workspace), false)
})

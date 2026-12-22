import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAP_SUITES, assertDocMapsGreen, mapGuardPlan } from '../../../tools/openspec/map-guard.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

interface MapGuardRunResult {
  status: number | null
  stdout?: string | Buffer
  stderr?: string | Buffer
}

type MapGuardRunFn = (command: string, args: readonly string[], options?: Record<string, unknown>) => MapGuardRunResult

type AssertDocMapsGreen = (opts?: {
  root?: string | undefined
  plan?: ReturnType<typeof mapGuardPlan> | undefined
  run?: MapGuardRunFn | undefined
}) => ReturnType<typeof assertDocMapsGreen>

const checkDocMaps = assertDocMapsGreen as AssertDocMapsGreen

test('the guard names the two map suites and both exist', () => {
  const plan = mapGuardPlan()
  assert.match(plan.command, /vitest(?:\.cmd)?$/)
  assert.deepEqual(plan.args, ['run', '--config', 'vitest.config.ts', '--project', 'node', ...MAP_SUITES])
  assert.deepEqual([...MAP_SUITES], ['tests/contracts/doc-structure.spec.ts', 'tests/contracts/spec-trace.spec.ts'])
  for (const suite of MAP_SUITES) {
    assert.ok(fs.existsSync(path.join(ROOT, suite)), `${suite} must exist`)
  }
})

test('a stale map refuses the archive with the offending line and the fix', () => {
  const run = (): MapGuardRunResult => ({
    status: 1,
    stdout: '✖ the src map names every source module\n  modules missing from packages/bizsim-pack/src/README.md: lib/new.mjs',
    stderr: '',
  })
  assert.throws(
    () => checkDocMaps({ root: ROOT, run }),
    (error: unknown) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, /cannot archive: the doc maps are stale/)
      assert.match(error.message, /pnpm test:spec/)
      assert.match(error.message, /lib\/new\.mjs/, 'the failing map line is quoted')
      return true
    },
  )
})

test('a green map passes through the child status', () => {
  const run = (): MapGuardRunResult => ({ status: 0, stdout: '# pass 120', stderr: '' })
  assert.equal(checkDocMaps({ root: ROOT, run }).status, 0)
})

test('a missing suite is named, not silently skipped', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'map-guard-'))
  try {
    assert.throws(
      () => checkDocMaps({ root: empty, run: () => ({ status: 0 }) }),
      /doc-map suite tests\/contracts\/doc-structure\.spec\.ts is missing/,
    )
  } finally {
    fs.rmSync(empty, { recursive: true, force: true })
  }
})

test('the archive CLI runs the guard before it renames the change', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tools/openspec/archive-change.ts'), 'utf8')
  const guard = source.search(/assertDocMapsGreen\(\{ root(?::\s*guardRoot)? \}\)/)
  const rename = source.indexOf('const result = closeout(root, {')
  assert.ok(guard > 0, 'archive-change must call the map guard')
  assert.ok(rename > guard, 'the guard must run before closeout/archive')
})

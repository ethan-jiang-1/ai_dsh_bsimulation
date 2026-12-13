/**
 * The child-process coverage bridge. These tests run a real Node child that
 * imports a `.ts` module, so the assertion is about V8 offsets and type
 * stripping in the same way the CLI children exercise them — not a stub.
 */
import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  childCoverageLcov,
  isCoverageSubject,
  resetChildCoverageDir,
  scriptPathOf,
  shouldCollectChildCoverage,
  v8ScriptsOf,
} from '../../../checks/test/child-coverage.ts'

test('resetChildCoverageDir empties the spool so a finished run leaves no V8 dumps behind', () => {
  const dir = tempRoot()
  try {
    fs.writeFileSync(path.join(dir, 'a.json'), '{}')
    fs.mkdirSync(path.join(dir, 'nested'))
    resetChildCoverageDir(dir)
    assert.deepEqual(fs.readdirSync(dir), [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function tempRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-child-cov-test-'))
}

function writeChild(root: string): { child: string; covDir: string } {
  fs.writeFileSync(path.join(root, 'helper.ts'), [
    'export function hit(value: number): number {',
    '  if (value > 1) return value * 2',
    '  return 0',
    '}',
    '',
    'export function missed(): number {',
    '  return 42',
    '}',
    '',
  ].join('\n'))
  fs.writeFileSync(path.join(root, 'child.ts'), [
    "import { hit } from './helper.ts'",
    '',
    'console.log(hit(2))',
    '',
  ].join('\n'))
  const covDir = path.join(root, 'v8')
  fs.mkdirSync(covDir, { recursive: true })
  return { child: path.join(root, 'child.ts'), covDir }
}

test('a spawned TypeScript child contributes real line and branch coverage', async () => {
  const root = tempRoot()
  try {
    const { child, covDir } = writeChild(root)
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_V8_COVERAGE: covDir }
    delete env.NODE_TEST_CONTEXT
    const run = spawnSync(process.execPath, [child], { cwd: root, env, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const lcov = await childCoverageLcov({ v8Dir: covDir, root, includePrefix: '' })
    assert.match(lcov, /SF:helper\.ts/, 'the child helper is in the report')
    assert.match(lcov, /DA:2,1/, 'the executed branch line is covered')
    assert.match(lcov, /DA:7,0/, 'the unexecuted function line is not covered')
    assert.match(lcov, /BRDA:2,/, 'branch data survives the conversion')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a later child adds the branch the first dump left uncovered', async () => {
  const root = tempRoot()
  try {
    fs.writeFileSync(path.join(root, 'helper.ts'), [
      'export function hit(value: number): number {',
      '  if (value > 1) return value * 2',
      '  return 0',
      '}',
      '',
    ].join('\n'))
    const shallow = path.join(root, 'shallow')
    const deep = path.join(root, 'deep')
    fs.mkdirSync(shallow)
    fs.mkdirSync(deep)
    runHit(root, shallow, 'low.ts', 'hit(0)')
    runHit(root, deep, 'high.ts', 'hit(2)')
    const covDir = path.join(root, 'v8')
    fs.mkdirSync(covDir)
    copyCoverageJson(shallow, covDir, '00-')
    copyCoverageJson(deep, covDir, '01-')
    const lcov = await childCoverageLcov({ v8Dir: covDir, root, includePrefix: '' })
    const taken = [...lcov.matchAll(/^BRDA:2,\d+,\d+,(\d+|-)$/gm)].map(match => match[1] ?? '')
    assert.ok(
      taken.length >= 2 && taken.every(count => Number(count) > 0),
      `both arms of hit() must survive the merge, got ${taken.join(',') || 'none'}\n${lcov}`,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function runHit(root: string, covDir: string, fileName: string, call: string): void {
  fs.writeFileSync(path.join(root, fileName), [
    "import { hit } from './helper.ts'",
    '',
    `console.log(${call})`,
    '',
  ].join('\n'))
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_V8_COVERAGE: covDir }
  delete env.NODE_TEST_CONTEXT
  const run = spawnSync(process.execPath, [path.join(root, fileName)], { cwd: root, env, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
}

function copyCoverageJson(from: string, to: string, prefix: string): void {
  const names = fs.readdirSync(from).filter(name => name.endsWith('.json'))
  assert.ok(names.length > 0, `no V8 dump in ${from}`)
  for (const name of names) {
    fs.copyFileSync(path.join(from, name), path.join(to, `${prefix}${name}`))
  }
}

test('a missing or empty V8 directory yields no lcov instead of throwing', async () => {
  const root = tempRoot()
  try {
    assert.equal(await childCoverageLcov({ v8Dir: path.join(root, 'absent'), root, includePrefix: '' }), '')
    const empty = path.join(root, 'empty')
    fs.mkdirSync(empty)
    assert.equal(await childCoverageLcov({ v8Dir: empty, root, includePrefix: '' }), '')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('only host subjects are converted', () => {
  assert.equal(isCoverageSubject('packages/bizsim-pack/scripts/bsim/args.ts'), true)
  assert.equal(isCoverageSubject('packages/bizsim-pack/src/lib/paths.ts'), true)
  assert.equal(isCoverageSubject('packages/bizsim-pack/lib/index.js'), false)
  assert.equal(isCoverageSubject('node_modules/ws/index.js'), false)
  assert.equal(isCoverageSubject('tests/cli/export.e2e.ts'), false)
  assert.equal(isCoverageSubject('packages/bizsim-pack/README.md'), false)
})

test('V8 documents and script urls are read defensively', () => {
  assert.deepEqual(v8ScriptsOf(null), [])
  assert.deepEqual(v8ScriptsOf({ result: 'nope' }), [])
  assert.deepEqual(v8ScriptsOf({ result: [{ url: 3 }, { url: 'file:///x.ts', functions: [] }] }).map(s => s.url), ['file:///x.ts'])
  assert.equal(scriptPathOf('node:internal/x', '/repo'), null)
  assert.equal(scriptPathOf('file:///repo/a/b.ts', '/repo'), 'a/b.ts')
})

test('shouldCollectChildCoverage limits child V8 capture to e2e and entry suites', () => {
  assert.equal(shouldCollectChildCoverage('tests/cli/setup.e2e.ts'), true)
  assert.equal(shouldCollectChildCoverage('C:\\repo\\tests\\entry\\client.entry.ts'), true)
  assert.equal(shouldCollectChildCoverage(undefined), true)
  assert.equal(shouldCollectChildCoverage('tests/checks/gates/static-shapes.test.ts'), false)
  assert.equal(shouldCollectChildCoverage('tests/lib/run/run.spec.ts'), false)
})

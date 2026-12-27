import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  STRICT_FILES,
  checkStaticShapes,
  checkStaticShapesAsync,
  checkedFiles,
  findStackedJsdocErrors,
  findStaleCommentTokenErrors,
  productFiles,
} from '../../../checks/gates/static-shapes.ts'
import { ROOT } from '../../helpers/run.ts'
import { tempDir } from '../../helpers/paths.ts'

function tmp() {
  return tempDir('bsim-shapes-')
}

test('an undeclared option property fails the shape gate', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'export function read({ id } = {}) { return id; }\n')
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /TS2339/)
})

test('an unknown key at a declared call site fails the shape gate', () => {
  const root = tmp()
  fs.writeFileSync(
    path.join(root, 'bad.mjs'),
    "/** @param {{ id?: string }} [options] */\nexport function read({ id } = {}) { return id; }\nread({ idx: 'x' });\n",
  )
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /TS2353/)
})

test('a clean object passes the shape gate', () => {
  const root = tmp()
  fs.writeFileSync(
    path.join(root, 'clean.mjs'),
    "/** @param {{ id?: string }} [options] */\nexport function read({ id } = {}) { return id; }\nread({ id: 'x' });\n",
  )
  const result = checkStaticShapes(root, { files: ['clean.mjs'], types: [] })
  assert.deepEqual(result, { ok: true, errors: [] })
})

test('an unused local fails the shape gate', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'const unused = 1;\nexport const value = 2;\n')
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /TS6133/)
})

test('an unstartable compiler is a gate error, not a crash', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'export function read({ id } = {}) { return id; }\n')
  const result = checkStaticShapes(root, {
    files: ['bad.mjs'],
    types: [],
    tscPath: path.join(root, 'missing-tsc.mjs'),
  })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /cannot run tsc/)
})

test('an empty file list is a failure, not a vacuous pass', () => {
  const root = tmp()
  const result = checkStaticShapes(root, { files: [] })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /no product files/)
  assert.match(result.errors.join('\n'), /packages\/bizsim-pack\/src/)
})

test('the product file list excludes the client half from the coverage floor', () => {
  const files = productFiles(ROOT)
  assert.ok(files.includes('packages/bizsim-pack/src/lib/state.ts'))
  assert.equal(
    files.some(file => file.startsWith('packages/bizsim-pack/src/client/')),
    false,
    'the client half enters the coverage floor with product-file-floor, not here',
  )
})

test('the shape gate checks the client modules but not the generated bundle', () => {
  const files = checkedFiles(ROOT)
  assert.ok(files.includes('packages/bizsim-pack/src/client/index.ts'), 'the module graph is shipped source')
  assert.equal(files.includes('packages/bizsim-pack/lib/client.js'), false, 'the bundle is an artifact')
  assert.equal(files.includes('packages/bizsim-pack/client/client.js'), false, 'no legacy client bundle')
  assert.equal(files.includes('packages/bizsim-pack/src/client/client.js'), false, 'no bundle under src/client')
})

test('strictFiles check covers all checkedFiles and catches unguarded nullable dereferences', () => {
  assert.deepEqual(
    [...STRICT_FILES].sort(),
    checkedFiles(ROOT),
    'STRICT_FILES must cover 100% of checkedFiles across host, CLI, and client source modules',
  )
  const root = tmp()
  fs.writeFileSync(
    path.join(root, 'strict-bad.mjs'),
    '/** @param {string | null} name */\nexport function len(name) { return name.length; }\n',
  )
  const nullable = checkStaticShapes(root, { files: ['strict-bad.mjs'], strictFiles: ['strict-bad.mjs'], types: [] })
  assert.equal(nullable.ok, false)
  assert.match(nullable.errors.join('\n'), /TS18047|possibly.*null/i)

  const isolated = tmp()
  fs.mkdirSync(path.join(isolated, 'packages/bizsim-pack/src'), { recursive: true })
  fs.writeFileSync(
    path.join(isolated, 'packages/bizsim-pack/src/isolated-null.mjs'),
    '/** @param {string | null} name */\nexport function len(name) { return name.length; }\n',
  )
  const isolatedRes = checkStaticShapes(isolated, { types: [] })
  assert.equal(isolatedRes.ok, false, 'default checkStaticShapes(root) must be root-isolated and enforce strictNullChecks')
  assert.equal(isolatedRes.errors.some(err => err.includes('missing strict file')), false)
  assert.match(isolatedRes.errors.join('\n'), /TS18047|possibly.*null/i)
})

test('strictFiles check catches unguarded nullable dereferences and fails on missing strict targets', () => {
  assert.ok(Array.isArray(STRICT_FILES) && STRICT_FILES.length >= 10, 'STRICT_FILES lists the core boundary modules')
  assert.ok(STRICT_FILES.includes('packages/bizsim-pack/src/lib/brief-core.ts'))
  assert.ok(STRICT_FILES.includes('packages/bizsim-pack/src/cockpit/process.ts'))
  for (const required of [
    'packages/bizsim-pack/src/client/settings/settings.tsx',
    'packages/bizsim-pack/src/client/process/process.tsx',
    'packages/bizsim-pack/src/client/contract/actions.ts',
    'packages/bizsim-pack/src/lib/digest.ts',
    'packages/bizsim-pack/src/lib/manual.ts',
    'packages/bizsim-pack/src/lib/ledger.ts',
    'packages/bizsim-pack/src/lib/session-log.ts',
    'packages/bizsim-pack/src/lib/calc.ts',
    'packages/bizsim-pack/src/lib/research.ts',
    'packages/bizsim-pack/src/hitl/egress.ts',
    'packages/bizsim-pack/src/cockpit/cases.ts',
  ]) {
    assert.ok(STRICT_FILES.includes(required), `STRICT_FILES must include ${required}`)
  }

  const root = tmp()
  fs.writeFileSync(
    path.join(root, 'strict-bad.mjs'),
    '/** @param {string | null} name */\nexport function len(name) { return name.length; }\n',
  )
  const nullable = checkStaticShapes(root, { files: ['strict-bad.mjs'], strictFiles: ['strict-bad.mjs'], types: [] })
  assert.equal(nullable.ok, false, 'pass-2 strictNullChecks must reject unguarded nullable dereference')
  assert.match(nullable.errors.join('\n'), /TS18047|possibly.*null/i)

  fs.writeFileSync(path.join(root, 'clean.mjs'), 'export const value = 1;\n')
  const missing = checkStaticShapes(root, { files: ['clean.mjs'], strictFiles: ['missing-strict.mjs'], types: [] })
  assert.equal(missing.ok, false, 'missing strictFiles target must fail closed')
  assert.match(missing.errors.join('\n'), /missing/i)
})

test('the shape gate rejects broad @ts-ignore, @ts-expect-error, @ts-nocheck, and eslint-disable directives', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'suppressed.mjs'), '// @ts-ignore\nexport const a = 1;\n/* eslint-disable */\nexport const b = 2;\n')
  const res = checkStaticShapes(root, { files: ['suppressed.mjs'], types: [] })
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /forbidden type\/lint suppression at suppressed\.mjs:1/)
  assert.match(res.errors.join('\n'), /forbidden type\/lint suppression at suppressed\.mjs:3/)
})

test('the shape gate rejects oxlint-disable, v8 ignore, and jscpd ignore directives', () => {
  const root = tmp()
  const lines = [
    '// oxlint-disable-next-line sonarjs/no-identical-functions',
    '// oxlint-disable-line typescript/no-floating-promises',
    '// oxlint-disable',
    '/* oxlint-disable */',
    '/* v8 ignore next */',
    '/* v8 ignore start */',
    '/* jscpd:ignore-start */',
    '// jscpd:ignore-stop',
    'export const value = 1;',
  ]
  fs.writeFileSync(path.join(root, 'suppressed.mjs'), `${lines.join('\n')}\n`)
  const res = checkStaticShapes(root, { files: ['suppressed.mjs'], types: [] })
  assert.equal(res.ok, false)
  for (const line of [1, 2, 3, 4, 5, 6, 7, 8]) {
    assert.match(res.errors.join('\n'), new RegExp(`forbidden type/lint suppression at suppressed\\.mjs:${line}\\b`))
  }
  assert.equal(res.errors.some(error => /suppressed\.mjs:9/.test(error)), false, 'a clean line stays clean')
})

test('checkStaticShapesAsync with noWrite skips creating runtime/cache build-info files', async () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack/src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/clean.mjs'), 'export const ok = 1\n')
  fs.writeFileSync(path.join(root, 'tsconfig.scripts.json'), JSON.stringify({
    compilerOptions: { noEmit: true, target: 'es2022', module: 'nodenext', moduleResolution: 'nodenext' },
    include: ['checks/**/*.ts'],
  }))
  fs.mkdirSync(path.join(root, 'checks'), { recursive: true })
  fs.writeFileSync(path.join(root, 'checks/probe.ts'), 'export const ready: number = 1\n')
  const res = await checkStaticShapesAsync(root, { types: [], noWrite: true })
  assert.equal(res.ok, true, res.errors.join('\n'))
  assert.equal(fs.existsSync(path.join(root, 'runtime/cache')), false, 'noWrite must not create runtime/cache')
})

test('static-shapes rejects block-comment ts-ignore, ts-expect-error, and ts-nocheck suppressions', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack/src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/a.ts'), '/* @ts-ignore */\nexport const x: number = "oops"\n')
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/b.ts'), '/** @ts-expect-error */\nexport const y: number = "oops"\n')
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/c.ts'), '/* @ts-nocheck */\nexport const z: number = 1\n')
  const res = checkStaticShapes(root, {
    files: [
      'packages/bizsim-pack/src/a.ts',
      'packages/bizsim-pack/src/b.ts',
      'packages/bizsim-pack/src/c.ts',
    ],
    types: [],
  })
  assert.equal(res.ok, false)
  const joined = res.errors.join('\n')
  assert.match(joined, /a\.ts/)
  assert.match(joined, /b\.ts/)
  assert.match(joined, /c\.ts/)
})

test('findStackedJsdocErrors catches displaced stacked JSDoc and exempts module headers and overloads', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack/src/lib'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'packages/bizsim-pack/src/lib/bad.ts'),
    [
      'export const a = 1',
      '/** Displaced comment for removed helper. */',
      '/** Real comment for b. */',
      'export function b(): number { return a }',
    ].join('\n'),
  )
  fs.writeFileSync(
    path.join(root, 'packages/bizsim-pack/src/lib/no-blank-top.ts'),
    [
      '/** Module header without blank separator. */',
      '/** Export comment. */',
      'export const x = 1',
    ].join('\n'),
  )
  fs.writeFileSync(
    path.join(root, 'packages/bizsim-pack/src/lib/good.ts'),
    [
      '/** Module header separated by blank line. */',
      '',
      '/** Exported overload signature one. */',
      'export function parse(v: string): string',
      '/** Exported overload signature two. */',
      'export function parse(v: number): number',
      'export function parse(v: string | number): string | number { return v }',
    ].join('\n'),
  )
  const errors = findStackedJsdocErrors(root)
  assert.equal(errors.length, 2, errors.join('\n'))
  assert.match(errors.join('\n'), /packages\/bizsim-pack\/src\/lib\/bad\.ts:2->3/)
  assert.match(errors.join('\n'), /packages\/bizsim-pack\/src\/lib\/no-blank-top\.ts:1->2/)
  assert.doesNotMatch(errors.join('\n'), /good\.ts/)
})

test('findStaleCommentTokenErrors flags ephemeral IDs and stale .mjs while sparing BUG-NNN and literals', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack/src/lib'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'packages/bizsim-pack/src/lib/sample.ts'),
    [
      '// Must keep guard (BUG-740, reviewer5).',
      '/* Previous CI failed in run 49026865409 before checks/terms.mjs migrated. */',
      '// Governed forwarders: scripts/bsim/cli.mjs and bin/bsim.mjs stay valid.',
      "export const msg = 'reviewer5 run 49026865409 checks/terms.mjs'",
      'export function tailComment(): number {',
      '  const value = 1',
      '  return value',
      '  // Trailing block comment (reviewer6)',
      '}',
      'export const obj = {',
      '  a: 1,',
      '  // Trailing object comment (run 49026865499)',
      '}',
    ].join('\n'),
  )
  const errors = findStaleCommentTokenErrors(root)
  assert.equal(errors.length, 5, errors.join('\n'))
  const joined = errors.join('\n')
  assert.match(joined, /"reviewer5"/)
  assert.match(joined, /"run 49026865409"/)
  assert.match(joined, /"checks\/terms\.mjs"/)
  assert.match(joined, /"reviewer6"/)
  assert.match(joined, /"run 49026865499"/)
  assert.doesNotMatch(joined, /BUG-740/)
  assert.doesNotMatch(joined, /cli\.mjs|bsim\.mjs/)
})

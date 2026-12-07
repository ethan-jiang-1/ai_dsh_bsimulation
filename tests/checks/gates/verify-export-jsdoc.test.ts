import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkExportJsdoc, collectExportJsdocViolations } from '../../../checks/gates/verify-export-jsdoc.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function makeFixtureRepo(files: Readonly<Record<string, string>>): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-export-jsdoc-'))
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(tmp, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf8')
  }
  return tmp
}

void test('verify-export-jsdoc rejects undocumented exported interface, const, and callable tags', () => {
  const tmp = makeFixtureRepo({
    'packages/bizsim-pack/package.json': JSON.stringify({
      name: 'dsh-bizsim-pack',
      exports: {
        '.': {
          types: './lib/types/src/index.d.ts',
          default: './lib/index.js',
        },
      },
    }),
    'packages/bizsim-pack/src/index.ts': [
      'export interface UndocOptions { readonly flag: boolean }',
      'export const UNDOC_CONST = 1',
      '/**',
      ' * Do work without documenting param or returns.',
      ' */',
      'export function runTask(count: number): number {',
      '  return count + 1',
      '}',
      'export { REACHABLE_UNDOC } from \'./helper.ts\'',
    ].join('\n'),
    'packages/bizsim-pack/src/helper.ts': [
      'export const INTERNAL_OR_UNREACHABLE_UNDOC = 2',
      'export const REACHABLE_UNDOC = 3',
    ].join('\n'),
  })

  try {
    const res = checkExportJsdoc(tmp)
    assert.equal(res.ok, false)
    const joined = res.errors.join('\n')
    assert.match(joined, /exported interface 'UndocOptions'/)
    assert.match(joined, /exported const 'UNDOC_CONST'/)
    assert.match(joined, /exported function 'runTask'.*missing @param count/)
    assert.match(joined, /exported function 'runTask'.*missing @returns/)
    assert.match(joined, /exported const 'REACHABLE_UNDOC'/)
    assert.doesNotMatch(joined, /INTERNAL_OR_UNREACHABLE_UNDOC/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

void test('verify-export-jsdoc exempts Cordis protocol exports and non-exported internals', () => {
  const tmp = makeFixtureRepo({
    'packages/bizsim-pack/package.json': JSON.stringify({
      name: 'dsh-bizsim-pack',
      exports: {
        '.': {
          types: './lib/types/src/index.d.ts',
          default: './lib/index.js',
        },
        './client': './lib/client.js',
      },
    }),
    'packages/bizsim-pack/src/index.ts': [
      '/**',
      ' * Public configuration contract.',
      ' */',
      'export interface PackConfig { readonly enabled?: boolean }',
      'export const name = \'bizsim-host\'',
      'export const Config = { \'~standard\': { version: 1 } }',
      'export function apply(): void {}',
      '/**',
      ' * Compute normalized count.',
      ' * @param input - raw input count.',
      ' * @returns clamped count.',
      ' */',
      'export function normalizeCount(input: number): number {',
      '  return Math.max(0, input)',
      '}',
    ].join('\n'),
    'packages/bizsim-pack/src/internal.ts': [
      'export interface InternalHelper { readonly id: string }',
      'export function undocumentedInternal(): number { return 1 }',
      'const localHelper = 1',
      'export { localHelper }',
      'export default function () { return 1 }',
    ].join('\n'),
    'packages/bizsim-pack/src/internal-default-arrow.ts': [
      'const internalArrow = () => 1',
      'export default internalArrow',
    ].join('\n'),
    'packages/bizsim-pack/src/client/index.ts': [
      'export const inject = [\'slots\']',
      'export function apply(): void {}',
    ].join('\n'),
  })

  try {
    const res = checkExportJsdoc(tmp)
    assert.deepEqual(res, { ok: true, errors: [] })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

void test('verify-export-jsdoc fails closed on unresolved exports and checks .tsx lib exports', () => {
  const tmpMissing = makeFixtureRepo({
    'packages/bizsim-pack/package.json': JSON.stringify({
      name: 'dsh-bizsim-pack',
      exports: {
        '.': {
          types: './lib/types/src/index.d.ts',
          default: './lib/index.js',
        },
        './missing': './lib/missing.js',
      },
    }),
    'packages/bizsim-pack/src/index.ts': 'export const name = \'bizsim-host\'\n',
  })

  const tmpTsx = makeFixtureRepo({
    'packages/bizsim-pack/package.json': JSON.stringify({
      name: 'dsh-bizsim-pack',
      exports: {
        './widget': './lib/widget.js',
      },
    }),
    'packages/bizsim-pack/src/widget.tsx': 'export const UndocWidget = () => null\n',
  })

  try {
    const missingRes = checkExportJsdoc(tmpMissing)
    assert.equal(missingRes.ok, false)
    assert.match(missingRes.errors.join('\n'), /exports\["\.\/missing"\] target "\.\/lib\/missing\.js" does not map/)

    const tsxRes = checkExportJsdoc(tmpTsx)
    assert.equal(tsxRes.ok, false)
    assert.match(tsxRes.errors.join('\n'), /exported const 'UndocWidget'/)
  } finally {
    fs.rmSync(tmpMissing, { recursive: true, force: true })
    fs.rmSync(tmpTsx, { recursive: true, force: true })
  }
})

void test('verify-export-jsdoc passes GREEN on repository packages', () => {
  const violations = collectExportJsdocViolations(ROOT)
  assert.deepEqual(violations, [])
})

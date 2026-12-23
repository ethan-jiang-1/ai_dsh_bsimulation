import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  checkLintAsync,
  ensureNativeOxlintConfig,
  lintFailure,
  LINT_TARGETS,
} from '../../../checks/gates/lint.ts'
import { ROOT } from '../../helpers/paths.ts'

test('a failed lint run names the file and rule, not just an exit code', () => {
  const [error] = lintFailure(1, [
    'tests/contracts/x.spec.ts:11:59: error typescript(no-unnecessary-type-assertion): unnecessary',
    'Found 1 warning and 1 error.',
  ].join('\n'))
  assert.match(error ?? '', /exit 1/)
  assert.match(error ?? '', /x\.spec\.ts:11:59/)
  assert.match(error ?? '', /no-unnecessary-type-assertion/)
})

test('the gate and the pnpm script lint the same roots', async () => {
  const pkg = await import('../../../package.json', { with: { type: 'json' } }) as { default: { scripts: Record<string, string> } }
  for (const target of LINT_TARGETS) assert.ok(pkg.default.scripts.lint?.includes(target), `pnpm lint drops ${target}`)
})

test('a signal exit is reported as a signal rather than a zero status', () => {
  assert.match(lintFailure(null, '')[0] ?? '', /exit signal/)
})

test('ensureNativeOxlintConfig strips jsPlugins, rebases globs under runtime/cache, and rotates stale hashes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-oxlint-native-cfg-'))
  try {
    const raw = fs.readFileSync(path.join(ROOT, '.oxlintrc.json'), 'utf8')
    fs.writeFileSync(path.join(tmp, '.oxlintrc.json'), raw)
    const first = ensureNativeOxlintConfig(tmp)
    assert.ok(first.startsWith(path.join(tmp, 'runtime/cache/oxlint-native-')), `unexpected path: ${first}`)
    assert.equal(ensureNativeOxlintConfig(tmp), first)

    const parsed = JSON.parse(fs.readFileSync(first, 'utf8')) as {
      $schema?: unknown
      options?: { typeAware?: boolean }
      ignorePatterns?: string[]
      overrides?: Array<{ files?: string[]; plugins?: string[]; jsPlugins?: unknown[]; rules?: Record<string, unknown> }>
    }
    assert.equal(parsed.$schema, undefined)
    assert.equal(parsed.options?.typeAware, true)
    assert.ok((parsed.ignorePatterns ?? []).every(p => p.startsWith('**/')))
    const overrides = parsed.overrides ?? []
    assert.ok(overrides.length > 0)
    assert.ok(overrides.every(o => !o.jsPlugins || o.jsPlugins.length === 0))
    assert.ok(overrides.every(o => (o.files ?? []).every(p => p.startsWith('**/'))))
    assert.ok(overrides.some(o => o.rules?.['typescript/no-floating-promises'] === 'error'))

    // Mutate config -> new hash replaces old cached file
    fs.writeFileSync(path.join(tmp, '.oxlintrc.json'), `${raw}\n`)
    const second = ensureNativeOxlintConfig(tmp)
    assert.notEqual(second, first)
    assert.equal(fs.existsSync(first), false, 'stale native config should be pruned')
    assert.equal(fs.existsSync(second), true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('nativeOnly checkLintAsync fails on native and type-aware violations while passing clean TS', async () => {
  const tmpDir = fs.mkdtempSync(path.join(ROOT, 'checks/verify/.oxlint-native-probe-'))
  const probeFile = path.join(tmpDir, 'probe.ts')
  try {
    fs.writeFileSync(
      probeFile,
      [
        'var legacyVar = 1',
        'void legacyVar',
        'async function asyncWork(): Promise<number> {',
        '  return await Promise.resolve(1)',
        '}',
        'export function caller(): void {',
        '  asyncWork()',
        '}',
        '',
      ].join('\n'),
    )
    const bad = await checkLintAsync(ROOT, { targets: [probeFile], nativeOnly: true })
    assert.equal(bad.ok, false, 'nativeOnly checkLintAsync must reject native and typeAware violations')
    const detail = bad.errors.join('\n')
    assert.match(detail, /no-var/)
    assert.match(detail, /no-floating-promises/)

    fs.writeFileSync(probeFile, 'export function cleanFn(x: number): number {\n  return x + 1\n}\n')
    const good = await checkLintAsync(ROOT, { targets: [probeFile], nativeOnly: true })
    assert.equal(good.ok, true, good.errors.join('\n'))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('preserves native Rust rules when stripping jsPlugins overrides', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-oxlint-keep-native-'))
  try {
    fs.writeFileSync(path.join(tmp, '.oxlintrc.json'), JSON.stringify({
      overrides: [{
        files: ['src/**/*.ts'],
        jsPlugins: ['./my-plugin.js'],
        rules: {
          'no-var': 'error',
          'my-plugin/custom': 'error',
        },
      }],
    }))
    const outPath = ensureNativeOxlintConfig(tmp)
    const parsed = JSON.parse(fs.readFileSync(outPath, 'utf8')) as {
      overrides: Array<{ jsPlugins?: unknown[]; rules?: Record<string, unknown> }>
    }
    assert.equal(parsed.overrides.length, 1)
    assert.equal(parsed.overrides[0]?.jsPlugins, undefined)
    assert.deepEqual(parsed.overrides[0]?.rules, { 'no-var': 'error' })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

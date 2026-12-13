import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDup, checkDupAsync } from '../../../checks/gates/dup.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OXLINT_BIN = path.join(ROOT, 'node_modules/.bin/oxlint')

test('staged oxlint catches >140 char max-len and sonarjs violations while passing clean TS', { timeout: 120_000 }, () => {
  const tmpDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bsim-oxlint-staged-'))
  try {
    fs.copyFileSync(path.join(ROOT, '.oxlintrc.json'), path.join(tmpDir, '.oxlintrc.json'))
    fs.copyFileSync(path.join(ROOT, '.oxlintrc.staged.json'), path.join(tmpDir, '.oxlintrc.staged.json'))
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'))
    const checksDir = path.join(tmpDir, 'checks/verify')
    fs.mkdirSync(checksDir, { recursive: true })
    const longFile = path.join(checksDir, 'long.ts')
    const params = Array.from({ length: 18 }, (_, i) => `a${i}: number`).join(', ')
    const expr = Array.from({ length: 18 }, (_, i) => `a${i}`).join(' + ')
    fs.writeFileSync(
      longFile,
      [
        'export function helperA(x: number): number {',
        '  return x + 1',
        '}',
        '',
        'export function helperB(x: number): number {',
        '  return x + 2',
        '}',
        '',
        `export const sum = (${params}): number => ${expr}`,
        '',
        'export function dupBranch(flag: boolean, x: number): number {',
        '  if (flag) {',
        '    return x + 1',
        '  } else {',
        '    return x + 1',
        '  }',
        '}',
        '',
      ].join('\n'),
    )
    const res = spawnSync(OXLINT_BIN, ['--config', path.join(tmpDir, '.oxlintrc.staged.json'), 'checks/verify/long.ts'], {
      cwd: tmpDir,
      encoding: 'utf8',
    })
    assert.notEqual(res.status, 0, 'oxlint must fail on lines exceeding 140 chars and sonarjs violations')
    const combined = `${res.stdout}\n${res.stderr}`
    assert.match(combined, /max-len/)
    assert.match(combined, /sonarjs/)

    const cleanFile = path.join(checksDir, 'clean.ts')
    fs.writeFileSync(cleanFile, 'export function add(a: number, b: number): number {\n  return a + b\n}\n')
    const ok = spawnSync(OXLINT_BIN, ['--config', path.join(tmpDir, '.oxlintrc.staged.json'), 'checks/verify/clean.ts'], {
      cwd: tmpDir,
      encoding: 'utf8',
    })
    assert.equal(ok.status, 0, `${ok.stdout}\n${ok.stderr}`)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('type-aware oxlint catches floating promises on project-included TS files', () => {
  const tmpDir = fs.mkdtempSync(path.join(ROOT, 'checks/verify/.oxlint-typeaware-probe-'))
  const probeFile = path.join(tmpDir, 'probe.ts')
  try {
    fs.writeFileSync(
      probeFile,
      'async function asyncWork(): Promise<number> {\n  return await Promise.resolve(1)\n}\nexport function caller(): void {\n  asyncWork()\n}\n',
    )
    const res = spawnSync(OXLINT_BIN, ['--config', path.join(ROOT, '.oxlintrc.json'), probeFile], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    assert.notEqual(res.status, 0, 'typeAware oxlint must catch floating promises')
    assert.match(`${res.stdout}\n${res.stderr}`, /no-floating-promises/)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('checkDup fails RED on >=6-line / >=60-token TS duplication and passes clean files', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-jscpd-neg-'))
  try {
    const block = [
      'export function computeScore(items: number[], bias: number, factor: number, cap: number): number {',
      '  let total = bias * factor + cap',
      '  for (const item of items) {',
      '    if (item > cap) total += (item - cap) * factor + bias',
      '    else if (item > 0) total += item * factor + cap',
      '    else total -= Math.abs(item) * factor + bias + cap',
      '  }',
      '  const adjusted = total > cap * 10 ? total - bias : total + bias',
      '  return adjusted * factor + cap',
      '}',
    ].join('\n')
    fs.writeFileSync(path.join(tmpDir, 'first.ts'), `${block}\n`)
    fs.writeFileSync(path.join(tmpDir, 'second.ts'), `${block.replace('computeScore', 'computeScoreCopy')}\n`)
    const configPath = path.join(ROOT, '.jscpd.json')
    const bad = checkDup(ROOT, [tmpDir], { configPath })
    assert.equal(bad.ok, false, 'checkDup must fail on >=6 line / 60 token duplicate')
    assert.match(bad.errors.join('\n'), /jscpd failed/)

    const badAsync = await checkDupAsync(ROOT, [tmpDir], { configPath })
    assert.equal(badAsync.ok, false, 'checkDupAsync must fail on >=6 line / 60 token duplicate')

    fs.writeFileSync(path.join(tmpDir, 'second.ts'), 'export const uniqueValue = 42\n')
    const ok = checkDup(ROOT, [tmpDir], { configPath })
    assert.equal(ok.ok, true, ok.errors.join('\n'))
    const okAsync = await checkDupAsync(ROOT, [tmpDir], { configPath })
    assert.equal(okAsync.ok, true, okAsync.errors.join('\n'))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

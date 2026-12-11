import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/run.ts'

/**
 * BUG-717: Windows has no executable association for `.mjs`, so spawning the
 * generated fake `dsh.mjs` as a program fails with `EFTYPE` before the canary
 * asserts anything. The script must go through `process.execPath`.
 *
 * The guard is a source scan because the defective path only exists on Windows:
 * a macOS/Linux run of the canary reports SKIP, so no behavioural test can see it.
 */
const CANARY = path.join(ROOT, 'checks/release/windows-canary.ts')

test('BUG-717: the Windows canary spawns the .mjs script through node, not as a program', () => {
  const source = fs.readFileSync(CANARY, 'utf8')
  // Broader than one identifier: every child-process launch in this file must name
  // `process.execPath`, because a generated `.mjs` is data on Windows, not a program.
  const launches = [...source.matchAll(/\b(?:execFileSync|spawnSync|execFile|spawn)\(\s*([^,\n]+)/g)]
  assert.ok(launches.length > 0, 'the canary spawns nothing; this guard would be vacuous')
  for (const [call, firstArg] of launches.map(match => [match[0], (match[1] ?? '').trim()])) {
    assert.equal(
      firstArg,
      'process.execPath',
      `the canary must spawn through process.execPath, not \`${firstArg}\` (${call})`,
    )
  }
})

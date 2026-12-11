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
  const directSpawns = [...source.matchAll(/execFileSync\(\s*dsh\s*,/g)]
  assert.deepEqual(
    directSpawns.map(match => match[0]),
    [],
    'the canary must not execute the generated .mjs directly (Windows reports EFTYPE)',
  )
  assert.match(
    source,
    /execFileSync\(\s*process\.execPath\s*,\s*\[\s*dsh\s*,/,
    'the canary must spawn the generated .mjs through process.execPath',
  )
})

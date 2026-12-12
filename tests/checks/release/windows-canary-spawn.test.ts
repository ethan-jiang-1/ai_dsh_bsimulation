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

test('the canary compares workspace paths through one normalization', () => {
  // `bsim setup` records `path.resolve(--workspace)`; `fs.realpathSync` resolves
  // symlinks and 8.3 names and on win32 may add the `\\?\` prefix. Comparing one
  // against the other failed on every run (60 of 60) even though the recorded
  // value was correct — the canary is `continue-on-error`, so it was zero signal.
  // Source scan for the same reason as BUG-717: the defect only exists on win32.
  const source = fs.readFileSync(CANARY, 'utf8')
  assert.doesNotMatch(
    source,
    /path\.resolve\(\s*setup\.workspace\?\.path\s*\)\s*!==\s*fs\.realpathSync/,
    'the canary must not compare a resolved path against a realpath',
  )
  assert.match(source, /sameDirectory\(/, 'the canary must compare through the shared helper')
})

test('sameDirectory compares identity, not spelling', () => {
  // The helper's behaviour is platform-neutral, but the module runs its canary
  // at import time and exits on non-win32, so it is asserted as source rather
  // than imported — the same reason BUG-717 is a source scan.
  //
  // Resolving both sides was tried first and is wrong: on win32 `realpathSync`
  // answers with the 8.3 short name (`RUNNER~1` for `runneradmin`), so it turns
  // the expected side into the short spelling while setup's recorded side keeps
  // the long one. `dev`/`ino` is the only comparison that does not depend on how
  // a name is spelled.
  const source = fs.readFileSync(CANARY, 'utf8')
  assert.match(source, /function sameDirectory\(a: string, b: string\): boolean/)
  assert.match(source, /fs\.statSync\(target\)/, 'identity must come from stat, not from a path spelling')
  assert.match(source, /\$\{stat\.dev\}:\$\{stat\.ino\}/, 'the comparison key must be device plus inode')
  assert.doesNotMatch(
    source,
    /return real\(a\) === real\(b\)/,
    'resolving both sides still fails when realpath itself changes the spelling',
  )
  assert.match(
    source,
    /if \(stat\.ino !== 0\) return/,
    'a filesystem that reports no inode must fall back rather than compare two empty identities',
  )
})

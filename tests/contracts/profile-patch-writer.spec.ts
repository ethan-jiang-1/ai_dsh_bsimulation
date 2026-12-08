import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const PACK = path.join(ROOT, 'packages/bizsim-pack')

/**
 * "The host owns the profile patch" is the pack's headline conformance claim, and
 * it survives only while there is exactly one sanctioned writer. That writer is
 * the 0.3.x legacy-row cleanup in `bsim uninstall`, which exists because DSH has
 * no host-side way to delete a row an older install inserted. This test keeps the
 * count at one: a second call site is a conformance break that a reviewer cannot
 * see in a diff of the call site itself.
 *
 * See `docs/distribution/pack-conformance.md` §4 and R-013.
 */
test('exactly one module writes the user profile patch', () => {
  const callers: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'lib') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) { walk(full); continue }
      if (!/\.(mjs|js|ts|tsx)$/.test(entry.name)) continue
      if (path.basename(full) === 'env.mjs' || path.basename(full) === 'env.ts') continue // the definition itself
      const text = fs.readFileSync(full, 'utf8')
      if (/\bwriteProfilePatch\s*\(/.test(text)) callers.push(path.relative(ROOT, full))
    }
  }
  walk(PACK)
  assert.deepEqual(
    callers,
    ['packages/bizsim-pack/scripts/bsim/commands/uninstall.ts'],
    'the profile patch has one sanctioned writer (bsim uninstall --legacy-rows); a second call site needs a D-line, not a commit',
  )
})

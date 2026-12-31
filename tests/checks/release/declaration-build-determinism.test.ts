import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'

test('declaration emit always rebuilds a clean program (reproducible .d.ts bytes)', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tools/build/pack.ts'), 'utf8')
  assert.match(
    source,
    /runTscAsync\(\['-b', tsconfigPath, '--force'\]/,
    'the pack declaration build must pass --force: incremental emit reorders union members and changes the tarball',
  )
  assert.doesNotMatch(
    source,
    /tsconfig\.host\.tsbuildinfo/,
    'the declaration build must not consult incremental build state',
  )
  assert.doesNotMatch(
    source,
    /entry\.name === 'types' && entry\.isDirectory\(\)\) continue/,
    'the build must clean lib/types too: stale declarations from an older tree leak into the tarball',
  )
})

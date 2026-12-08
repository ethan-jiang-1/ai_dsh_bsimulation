import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { shippedFiles } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'

const PACK = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)), 'packages/bizsim-pack')

test('shippedFiles matches pnpm pack --dry-run --json for the live manifest', () => {
  const output = execFileSync('pnpm', ['pack', '--dry-run', '--json'], {
    cwd: PACK,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120000,
  })
  const entry = JSON.parse(output) as { files?: Array<{ path: string }> }
  const packed = new Set((entry.files ?? []).map(file => file.path))
  const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as Record<string, unknown>
  const shipped = shippedFiles(PACK, manifest)
  const missing = [...packed].filter(rel => !shipped.has(rel)).sort()
  const extra = [...shipped].filter(rel => !packed.has(rel)).sort()
  assert.deepEqual({ missing, extra }, { missing: [], extra: [] })
})

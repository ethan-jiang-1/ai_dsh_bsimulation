import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildPack } from '../../../tools/build/pack.ts'

test('a missing built artifact tells the operator to run build:pack', async () => {
  const packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-missing-'))
  try {
    await assert.rejects(
      buildPack({ packDir, check: true }),
      /run pnpm build:pack/,
    )
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true })
  }
})

import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r2-question-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

test('a leading-whitespace heading question is refused before the case is published', () => {
  for (const [index, question] of ['  ## Next', '\t## Next', '  ## Where this is'].entries()) {
    const root = tempDir(`heading-${index}`)
    const runDir = path.join(root, 'case')
    assert.throws(
      () => initRun({ runDir, bpPath: BP, runType: 'quick_review', question }),
      /question/,
      `question ${JSON.stringify(question)} must be refused at init`,
    )
    assert.equal(fs.existsSync(runDir), false, 'a refused init must not publish a case directory')
  }
  // Boundary: the ordinary leading-whitespace bullet is not block structure.
  const root = tempDir('bullet')
  assert.doesNotThrow(() => initRun({
    runDir: path.join(root, 'case'),
    bpPath: BP,
    runType: 'quick_review',
    question: '  - phase: closed',
  }))
})

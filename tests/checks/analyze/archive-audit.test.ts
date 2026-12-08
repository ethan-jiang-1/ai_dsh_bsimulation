import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { auditArchive } from '../../../probes/analyze/archive.mjs'
import { tempRoot } from '../../helpers/paths.mjs'

function writeTasks(root: string, name: string, text: string): void {
  const dir = path.join(root, 'openspec/changes/archive', name)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'tasks.md'), text, 'utf8')
}

const COMPLETE = `# Tasks

## 1. Work

- [x] 1.1 a test

## Delivery Record

- 外部行为: the behavior changed
- 影响面: one module
- 实际跑了什么: \`pnpm test\` green 1/1
- 未执行的检查: none: no model run

## Deviation Register

- none: matches
`

test('an archived change with an open box is incomplete', () => {
  const root = tempRoot()
  writeTasks(root, 'change-a', COMPLETE.replace('- [x] 1.1', '- [ ] 1.1'))
  const [result] = auditArchive(root)
  assert.ok(result)
  assert.match(result.errors.join('; '), /open task box/)
})

test('an archived change with an empty Delivery Record field is incomplete', () => {
  const root = tempRoot()
  writeTasks(root, 'change-a', COMPLETE.replace('- 实际跑了什么: `pnpm test` green 1/1', '- 实际跑了什么:'))
  const [result] = auditArchive(root)
  assert.ok(result)
  assert.match(result.errors.join('; '), /实际跑了什么 is empty/)
})

test('a Delivery Record field filled as a nested list is not empty', () => {
  const root = tempRoot()
  writeTasks(root, 'change-a', COMPLETE
    .replace('- 影响面: one module', '- 影响面:\n  - `checks/gates/release.mjs`\n  - `README.md`')
    .replace('- 实际跑了什么: `pnpm test` green 1/1', '- 实际跑了什么:\n  - `pnpm test` green 1/1\n  - `pnpm verify` all gates pass'))
  const [result] = auditArchive(root)
  assert.ok(result)
  assert.deepEqual(result.errors, [])
})

test('a nested list does not swallow the field that follows it', () => {
  const root = tempRoot()
  writeTasks(root, 'change-a', COMPLETE
    .replace('- 影响面: one module', '- 影响面:\n  - `README.md`')
    .replace('- 未执行的检查: none: no model run', '- 未执行的检查:'))
  const [result] = auditArchive(root)
  assert.ok(result)
  assert.match(result.errors.join('; '), /未执行的检查 is empty/)
  assert.doesNotMatch(result.errors.join('; '), /影响面 is empty/)
})

test('a complete archived change passes', () => {
  const root = tempRoot()
  writeTasks(root, 'change-a', COMPLETE)
  const [result] = auditArchive(root)
  assert.ok(result)
  assert.deepEqual(result.errors, [])
})

test('a proposal class marks a v2 closeout, absent class marks v1', () => {
  const root = tempRoot()
  writeTasks(root, 'change-v1', COMPLETE)
  writeTasks(root, 'change-v2', COMPLETE)
  fs.writeFileSync(path.join(root, 'openspec/changes/archive/change-v2/proposal.md'), '# Proposal\n\n## Routing\n\n- class: contract\n', 'utf8')
  const results = auditArchive(root)
  const v1 = results.find(result => result.name === 'change-v1')
  const v2 = results.find(result => result.name === 'change-v2')
  assert.ok(v1)
  assert.ok(v2)
  assert.equal(v1.version, 'v1')
  assert.equal(v2.version, 'v2')
})

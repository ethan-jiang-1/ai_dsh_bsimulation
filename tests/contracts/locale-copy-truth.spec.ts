import { test } from 'vitest'
import assert from 'node:assert/strict'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN_INTAKE } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts'
import { ZH_INTAKE } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts'
import { relativeTime } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { fill } from '../../packages/bizsim-pack/src/client/contract/style.ts'

const zh = { ...ZH, ...ZH_INTAKE } as Record<string, string>
const en = { ...EN, ...EN_INTAKE } as Record<string, string>

test('the cases footer places the count inside the sentence', () => {
  assert.match(zh['cases.notRun'] ?? '', /\{n\}/)
  assert.match(en['cases.notRun'] ?? '', /\{n\}/)
  assert.equal(fill(zh['cases.notRun'] ?? '', { n: 2 }), '另有 2 个工作区不是案件')
  assert.equal(fill(en['cases.notRun'] ?? '', { n: 2 }), '2 other workspaces are not cases')
})

test('the dissent label names the seat and separates it', () => {
  assert.equal(zh['brief.againstDissent'], '反方')
  assert.equal(en['brief.againstDissent'], 'Dissent —')
})

test('the PEV summary is one template with a classifier', () => {
  assert.match(zh['process.pevSummary'] ?? '', /第 \{iteration\} 轮验证/)
  assert.match(en['process.pevSummary'] ?? '', /^Iteration \{iteration\}/)
  assert.equal(fill(zh['process.pevSummary'] ?? '', { iteration: 1, total: 3, minor: 1, major: 0, critical: 2 }),
    '第 1 轮验证：3 条发现（轻微 1 / 重要 0 / 关键 2）')
})

test('the zh reliability clause keeps the verb and result adjacent', () => {
  assert.equal(zh['process.reliabilityValidation'], '验证{verdict}')
})

test('the en readiness badge states readiness with its gap qualifier', () => {
  assert.equal(en['readiness.ready_with_gaps'], 'Ready with owned gaps')
})

test('the zh document action names the action', () => {
  assert.equal(zh['docActions.copyFinal'], '复制一页纸')
  assert.equal(en['docActions.copyFinal'], 'Copy')
})

test('a timestamp uses the locale its copy is rendered in', () => {
  const past = new Date(Date.now() - 3 * 86_400_000).toISOString()
  assert.equal(relativeTime(past, 'ja', Date.now()), relativeTime(past, 'en', Date.now()))
  assert.match(relativeTime(past, 'ja', Date.now()) ?? '', /days ago|day ago/)
  assert.match(relativeTime(past, 'zh-CN', Date.now()) ?? '', /天/)
})

test('the empty-case hint has no stray spaces inside the sentence', () => {
  assert.ok(!/[\u4e00-\u9fff] [\u4e00-\u9fff]/.test(zh['brief.noCaseHint'] ?? ''))
})

test('the en PEV verdict badge is a label, not a lowercase fragment', () => {
  for (const value of ['process.verdict.pass', 'process.verdict.fail', 'process.verdict.human_review_required']) {
    assert.match(en[value] ?? '', /^[A-Z]/, `${value} is capitalized`)
  }
})

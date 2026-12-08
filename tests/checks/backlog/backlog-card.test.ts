import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { type Card, parseChangeMap, permanentRegression, readCard, redGreenErrors, reviewErrors } from '../../../tools/backlog/card.ts'
import { parseFrontmatter, setFrontmatter } from '../../../tools/backlog/frontmatter.ts'
import { tempRoot, write } from '../../helpers/paths.mjs'

function change(root: string, id: string, { klass = 'contract', skip = false, delta = true } = {}): void {
  const dir = path.join(root, 'openspec/changes', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, '.openspec.yaml'), `schema: bizsim\n${skip ? 'skip_specs: true\n' : ''}`, 'utf8')
  fs.writeFileSync(path.join(dir, 'proposal.md'), `# Proposal\n\n## Routing\n\n- class: ${klass}\n`, 'utf8')
  if (delta) write(root, `openspec/changes/${id}/specs/run-protocol/spec.md`, '## ADDED Requirements\n\n### Requirement: x\n\nText.\n')
}

function issueCard(changes = ['change-a']): Card {
  return {
    id: 'card-1',
    file: '',
    pool: 'issues',
    text: '',
    fm: { status: '已结', opened: '2026-10-22', type: 'Task' },
    fmErrors: [],
    hasFrontmatter: true,
    map: {
      body: '', count: null, changes, carriedBy: null,
      whyThisMany: null, notSplitBecause: null, landingOrder: null,
    },
    header: { status: '已结', type: null, created: null, severity: null, fix: null, head: '', legacy: false },
  }
}

test('frontmatter parsing ignores blank lines and reports malformed keys', () => {
  const parsed = parseFrontmatter(`---
status: 待落地
opened: 2026-10-22

type: Task
not a key
---
# body
`)
  assert.ok(parsed)
  const fmData = parsed.data as { status?: string; type?: string }
  assert.equal(fmData.status, '待落地')
  assert.equal(fmData.type, 'Task')
  assert.match(parsed.errors.join('; '), /not key: value/)
})

test('the writer preserves unknown keys and order and can remove a key', () => {
  const text = `---
status: 推敲中
opened: 2026-10-22
custom: keep me
---

# Card
`
  const updated = setFrontmatter(text, { status: '待落地', review: 'agent' }, ['opened'])
  assert.match(updated, /^status: 待落地$/m)
  assert.match(updated, /^custom: keep me$/m)
  assert.match(updated, /^review: agent$/m)
  assert.doesNotMatch(updated, /^opened:/m)
  assert.match(updated, /# Card/)
})

test('a legacy header is read but is not frontmatter', () => {
  const root = tempRoot()
  write(root, '_backlog/issues/legacy.md', `# Issue: legacy

> 立卡: 2026-10-20 | 状态: 推敲中 | 类型: Task

## 问题与期望结果

x
`)
  const card = readCard(root, 'legacy')
  assert.ok(card)
  assert.equal(card.hasFrontmatter, false)
  assert.equal(card.header.status, '推敲中')
  assert.equal(card.header.type, 'Task')
})

test('a contract change with a delta requires agent|user, not a skip', () => {
  const root = tempRoot()
  change(root, 'change-a')
  const card = issueCard()
  assert.deepEqual(reviewErrors(root, card, {
    review: 'agent', reviewed: '2026-10-22', reviewer: 'agent', review_note: 'checked',
  }), [])
  assert.match(reviewErrors(root, card, {
    review: 'skipped', reviewed: '2026-10-22', review_note: 'docs only',
  }).join('; '), /contract change requires review: agent\|user/)
})

test('a protected change requires a human reviewer', () => {
  const root = tempRoot()
  change(root, 'change-a', { klass: 'protected' })
  const card = issueCard()
  assert.match(reviewErrors(root, card, {
    review: 'agent', reviewed: '2026-10-22', reviewer: 'agent', review_note: 'x',
  }).join('; '), /protected change requires review: user/)
  assert.deepEqual(reviewErrors(root, card, {
    review: 'user', reviewed: '2026-10-22', reviewer: 'human:bowhead', review_note: 'approved',
  }), [])
})

test('skip_specs and 0-change cards may skip with a reason', () => {
  const root = tempRoot()
  change(root, 'change-a', { skip: true, delta: false })
  const card = issueCard()
  assert.deepEqual(reviewErrors(root, card, {
    review: 'skipped', reviewed: '2026-10-22', review_note: 'docs/tooling only',
  }), [])

  const zero = issueCard([])
  assert.deepEqual(reviewErrors(root, zero, {
    review: 'skipped', reviewed: '2026-10-22', review_note: 'direct edit',
  }), [])
  assert.match(reviewErrors(root, zero, {
    review: 'skipped', reviewed: '2026-10-22',
  }).join('; '), /needs review_note/)
})

test('a pending Change map reads its "none" fields as absent', () => {
  const text = `## Change map

- change_count: pending
- changes: none
- carried_by: none
- why_this_many: the boundary is open until the owner chooses
- not_split_because: both options land in the same composition
- landing_order: none
`
  const map = parseChangeMap(text)
  assert.ok(map)
  assert.equal(map.count, 'pending')
  assert.deepEqual(map.changes, [], 'the literal none is not a change id')
  assert.equal(map.carriedBy, null, 'carried_by: none must not read as carrying a change')
})

test('red-green evidence requires a named test, a patch, and a system path', () => {
  const root = tempRoot()
  write(root, 'tests/fixture.spec.mjs', "import test from 'node:test';\ntest('a guard bites', () => {});\n")
  const base = [
    '## 修好判据',
    '',
    '- 永久回归: tests/fixture.spec.mjs :: a guard bites',
    '',
    '## 修复关联',
    '',
    '`tests/fixture.spec.mjs`',
    '',
  ].join('\n')
  assert.match(redGreenErrors(root, base).join('; '), /红绿证据/)

  const full = `${base}
## 红绿证据

- 先红: \`node --test\` -> not ok
- 后绿: \`node --test\` -> pass
- 变异: \`pnpm backlog:prove-red bug\`

\`\`\`diff
--- a/guard.mjs
+++ b/guard.mjs
@@ -1 +1 @@
-export const guard = true;
+export const guard = false;
\`\`\`
`
  assert.deepEqual(redGreenErrors(root, full), [])
  const perm = permanentRegression(full)
  assert.ok(perm)
  assert.equal(perm.title, 'a guard bites')

  const direct = full.replace('- 永久回归: tests/fixture.spec.mjs :: a guard bites', '- 永久回归: direct: test-only')
  assert.match(redGreenErrors(root, direct).join('; '), /must name a test/)
})

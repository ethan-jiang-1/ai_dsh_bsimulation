import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { findCard, moveCard } from '../../../tools/backlog/move.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

interface MoveCardOptions {
  id: string
  status: string
  change?: string | null
  archive?: boolean
  review?: string | null
  reviewed?: string | null
  reviewer?: string | null
  note?: string | null
  blockedBy?: string | null
  date?: string | null
}

interface MoveCardResult {
  file: string
  archived: boolean
}

const runMoveCard = moveCard as (root: string, opts: MoveCardOptions) => MoveCardResult

/**
 * Register one defect class in a temp root's ledger, with every field the class
 * gate demands (a placeholder label/owner/asset/status is a red).
 */
function registerClass(root: string, slug: string): void {
  const file = path.join(root, 'probes/analyze/defect-families.json')
  const current: { schema: number; families: Record<string, unknown>; bugs: Record<string, string> } = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8')) as { schema: number; families: Record<string, unknown>; bugs: Record<string, string> }
    : { schema: 1, families: {}, bugs: {} }
  // a class row's asset must be a real file, or minting a class is free
  write(root, 'tests/a.spec.ts', '// class asset\n')
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({
    ...current,
    families: {
      ...current.families,
      [slug]: { label: `class ${slug}`, owner: 'tools/x.ts', asset: 'tests/a.spec.ts', status: 'seeded' },
    },
  }))
}

/** The `## 修复编组` block a ready card needs once the class gate is live. */
function groupingBlock({
  grouping = 'solo',
  slug = 'shell-guard-parsegap',
  round = 1,
  escalation = 'none',
  asset = null,
  reason = null,
}: {
  grouping?: string
  slug?: string
  round?: number
  escalation?: string
  asset?: string | null
  reason?: string | null
} = {}): string {
  return [
    '## 修复编组',
    '',
    `- 编组: ${grouping}`,
    `- 类别: ${slug}`,
    `- 第几轮: ${round}`,
    `- 升格: ${escalation}`,
    ...(round >= 2 ? ['- 前提证伪: the previous premise was falsified by a counterexample'] : []),
    ...(asset ? [`- 升格资产: ${asset}`] : []),
    ...(reason ? [`- 局部补丁理由: ${reason}`] : []),
    '',
  ].join('\n')
}

function issue(
  root: string,
  id: string,
  {
    status = '推敲中',
    count = '1',
    changes = '`change-a`',
    carriedBy = null,
    acceptance = '- observable',
    tradeoff = '- one option lost: complexity',
    type = 'Task',
  }: {
    status?: string
    count?: string
    changes?: string
    carriedBy?: string | null
    acceptance?: string
    tradeoff?: string
    type?: string
  } = {},
): string {
  const map = `## Change map

- change_count: ${count}
- changes: ${changes}
${carriedBy ? `- carried_by: ${carriedBy}\n` : ''}- why_this_many: one boundary
- not_split_because: one landing
- landing_order: 1/1
`
  return write(root, `_backlog/issues/${id}.md`, `---
status: ${status}
opened: 2026-10-22
type: ${type}
---

# Issue: ${id}

## 问题与期望结果

x

## 方案与取舍

${tradeoff}

## 验收标准

${acceptance}

## OpenSpec 落点

- capability: \`openspec/specs/run/protocol\`
- 入口: \`pnpm test\`
- 看到: the guard passes
- 反例: the named test goes red
- 证据面: \`tests/fixture.spec.ts\`
- 明确不做: unrelated behavior

${map}
`)
}

function bug(
  root: string,
  id: string,
  {
    status = '调查中',
    fix = 'none',
    review = null,
    family = 'shell-guard-parsegap',
  }: { status?: string; fix?: string; review?: string | null; family?: string } = {},
): string {
  const reviewFields = review
    ? `review: ${review}\nreviewed: 2026-10-22\nreviewer: agent\nreview_note: reviewed\n`
    : ''
  const title = `a ${id} regression`
  write(root, 'tests/fixture.spec.mjs', `import test from 'node:test';\ntest('${title}', () => {});\n`)
  registerClass(root, family)
  return write(root, `_backlog/bugs/${id}.md`, `---
status: ${status}
opened: 2026-10-22
severity: P1
fix: ${fix}
family: ${family}
${reviewFields}---

# Bug: ${id}

## 症状

s

## 根因

r

## 复现

p

${groupingBlock()}

## 修好判据

- 永久回归: tests/fixture.spec.mjs :: ${title}

## 红绿证据

- 先红: \`node --test\` -> not ok
- 后绿: \`node --test\` -> pass
- 变异: \`pnpm backlog:prove-red ${id}\`

\`\`\`diff
--- a/guard.mjs
+++ b/guard.mjs
@@ -1 +1 @@
-export const guard = true;
+export const guard = false;
\`\`\`

## 修复关联

\`tests/fixture.spec.mjs\`
`)
}

function archivedChange(root: string, id: string, date = '2026-10-22'): void {
  const active = path.join(root, 'openspec/changes', id)
  const archived = path.join(root, 'openspec/changes/archive', `${date}-${id}`)
  fs.mkdirSync(path.dirname(archived), { recursive: true })
  if (fs.existsSync(active)) fs.renameSync(active, archived)
  else fs.mkdirSync(archived, { recursive: true })
}

function activeChange(root: string, id: string): void {
  fs.mkdirSync(path.join(root, 'openspec/changes', id), { recursive: true })
}

test('待落地 requires the ready sections and a decided map, then writes the status', () => {
  const root = tempRoot()
  const file = issue(root, 'card-a')
  runMoveCard(root, { id: 'card-a', status: '待落地' })
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 待落地$/m)

  const thin = issue(root, 'card-b', { tradeoff: '' })
  assert.throws(() => runMoveCard(root, { id: 'card-b', status: '待落地' }), /方案与取舍/)
  assert.match(fs.readFileSync(thin, 'utf8'), /^status: 推敲中$/m)
})

test('待落地 requires a real OpenSpec seed and names the missing or placeholder field', () => {
  const root = tempRoot()
  const file = issue(root, 'card-a')
  const seeded = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, seeded.replace(/## OpenSpec 落点[\s\S]*?(?=\n## )/, ''), 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '待落地' }), /OpenSpec 落点/)
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 推敲中$/m)

  fs.writeFileSync(file, seeded.replace('- 反例: the named test goes red\n', ''), 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '待落地' }), /OpenSpec 落点\.反例 is empty/)

  fs.writeFileSync(file, seeded.replace('- 入口: `pnpm test`', '- 入口: <entry>'), 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '待落地' }), /OpenSpec 落点\.入口 is a placeholder/)

  fs.writeFileSync(file, seeded, 'utf8')
  runMoveCard(root, { id: 'card-a', status: '待落地' })
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 待落地$/m)
})

test('a pending map refuses 待落地', () => {
  const root = tempRoot()
  issue(root, 'card-p', { count: 'pending', changes: 'none' })
  assert.throws(() => runMoveCard(root, { id: 'card-p', status: '待落地' }), /Change map/)
})

test('an illegal issue transition is refused without writing', () => {
  const root = tempRoot()
  const file = issue(root, 'card-a', { status: '待落地' })
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '推敲中' }), /not a legal transition/)
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 待落地$/m)
})

test('已结 needs a review and every named change archived', () => {
  const root = tempRoot()
  const file = issue(root, 'card-a', { status: '待落地' })
  activeChange(root, 'change-a')
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '已结' }), /review|archived/i)
  archivedChange(root, 'change-a')
  const result = runMoveCard(root, {
    id: 'card-a',
    status: '已结',
    review: 'agent',
    reviewer: 'agent',
    note: 'reviewed the change and the acceptance evidence',
  })
  assert.equal(result.archived, true)
  assert.equal(result.file, path.join(root, '_backlog/_archive/issues/card-a.md'))
  const text = fs.readFileSync(result.file, 'utf8')
  assert.match(text, /^status: 已结$/m)
  assert.match(text, /^review: agent$/m)
  assert.match(text, /- change: `change-a` \(archived 2026-10-22\)/)
  assert.equal(fs.existsSync(file), false)
})

test('需要人 needs blocked_by and a user note to leave', () => {
  const root = tempRoot()
  const file = issue(root, 'card-a')
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '需要人' }), /blocked-by/)
  runMoveCard(root, { id: 'card-a', status: '需要人', blockedBy: 'human:bowhead' })
  assert.match(fs.readFileSync(file, 'utf8'), /^blocked_by: human:bowhead$/m)
  assert.throws(() => runMoveCard(root, { id: 'card-a', status: '待落地' }), /user's answer/)
  runMoveCard(root, { id: 'card-a', status: '待落地', note: 'approved by bowhead' })
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /blocked_by/)
})

test('a bug must be ready, then landed, then reviewed and archived', () => {
  const root = tempRoot()
  const file = bug(root, 'bug-a')
  const empty = write(root, '_backlog/bugs/bug-empty.md', `---
status: 调查中
opened: 2026-10-22
severity: P1
fix: none
family: shell-guard-parsegap
---

# Bug: empty

## 症状

s

## 根因

## 复现

p

## 修好判据

f

## 修复关联
`)
  assert.throws(() => runMoveCard(root, { id: 'bug-empty', status: '修就绪' }), /根因/)
  runMoveCard(root, { id: 'bug-a', status: '修就绪' })
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '已落修' }), /fix/)
  activeChange(root, 'fix-a')
  runMoveCard(root, { id: 'bug-a', status: '已落修', change: 'fix-a' })
  assert.match(fs.readFileSync(file, 'utf8'), /^fix: fix-a$/m)
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '已修' }), /archived/)
  archivedChange(root, 'fix-a')
  const result = runMoveCard(root, {
    id: 'bug-a',
    status: '已修',
    review: 'agent',
    reviewer: 'agent',
    note: 'criteria observed; backlog:prove-red RED then GREEN; evidence in 修复关联',
  })
  assert.equal(result.file, path.join(root, '_backlog/_archive/bugs/bug-a.md'))
  const text = fs.readFileSync(result.file, 'utf8')
  assert.match(text, /^status: 已修$/m)
  assert.match(text, /^fix: fix-a$/m)
  assert.match(text, /^review: agent$/m)
  assert.equal(fs.existsSync(empty), true)
})

test('a bug cannot land without a change, a red→green section, or a diff', () => {
  const root = tempRoot()
  bug(root, 'bug-a')
  runMoveCard(root, { id: 'bug-a', status: '修就绪' })
  activeChange(root, 'fix-a')
  const file = path.join(root, '_backlog/bugs/bug-a.md')
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, text.replace(/## 红绿证据[\s\S]*?## 修复关联/, '## 修复关联'), 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '已落修', change: 'fix-a' }), /红绿证据/)

  fs.writeFileSync(file, text.replace(/```diff[\s\S]*?```/, ''), 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '已落修', change: 'fix-a' }), /diff/)

  fs.writeFileSync(file, text, 'utf8')
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '已落修', change: 'direct' }), /direct is retired/)
})

test('不修 needs a reason and a user/skipped review', () => {
  const root = tempRoot()
  const file = bug(root, 'bug-a', { status: '修就绪' })
  assert.throws(() => runMoveCard(root, { id: 'bug-a', status: '不修', review: 'skipped' }), /不修 needs --note|review_note/)
  const result = runMoveCard(root, {
    id: 'bug-a',
    status: '不修',
    review: 'skipped',
    note: 'not reproducible on the supported host',
  })
  assert.equal(result.file, path.join(root, '_backlog/_archive/bugs/bug-a.md'))
  const text = fs.readFileSync(result.file, 'utf8')
  assert.match(text, /^status: 不修$/m)
  assert.match(text, /^review: skipped$/m)
  assert.match(text, /review_note: not reproducible/)
  assert.equal(fs.existsSync(file), false)
})

test('research 已定性 needs a conclusion and a review, and refuses an archive move', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/research/thread/README.md', `---
status: 调研中
opened: 2026-10-22
---

# thread

> 问题：q
> 消费者：—
> 产出的卡：—
> 结论：—
> 归档：—
`)
  assert.throws(() => runMoveCard(root, { id: 'thread', status: '已定性', review: 'agent', reviewer: 'agent' }), /结论/)
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('> 结论：—', '> 结论：答案是 x'), 'utf8')
  runMoveCard(root, { id: 'thread', status: '已定性', review: 'agent', reviewer: 'agent', note: 'evidence checked' })
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 已定性$/m)
  assert.throws(() => runMoveCard(root, { id: 'thread', status: '已定性', archive: true }), /git mv/)
  const foundThread = findCard(root, 'thread')
  assert.ok(foundThread)
  assert.equal(foundThread.pool, 'research')
})

test('a legacy card is migrated to frontmatter on the first move', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/issues/legacy.md', `# Issue: legacy

> 立卡: 2026-10-20 | 状态: 推敲中 | 类型: Task

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

z

## OpenSpec 落点

- capability: none: wording only
- 入口: \`pnpm test\`
- 看到: wording matches
- 反例: a mismatch fails
- 证据面: \`tests/fixture.spec.ts\`
- 明确不做: no behavior change

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: wording only
- not_split_because: no behavior delta
- landing_order: n/a
`)
  runMoveCard(root, { id: 'legacy', status: '待落地' })
  const text = fs.readFileSync(file, 'utf8')
  assert.match(text, /^status: 待落地$/m)
  assert.match(text, /^opened: 2026-10-20$/m)
  assert.match(text, /^type: Task$/m)
})

test('修就绪 enforces non-none kebab-case family on cluster bugs while keeping solo bugs zero-overhead', () => {
  const root = tempRoot()
  registerClass(root, 'dsh-client-contract')
  const makeClusterBug = (id: string, { family = 'none', grouping = 'cluster', round = 1 }: { family?: string; grouping?: string; round?: number } = {}): string => write(root, `_backlog/bugs/${id}.md`, `---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: ${family}
---

# Bug: ${id}

## 根因

Shared contract defect.

${groupingBlock({ grouping, slug: family, round })}

## 修好判据

- 永久回归: tests/fixture.spec.mjs :: regression
`)

  // 1. cluster + family: none -> rejected
  makeClusterBug('bug-cluster-none', { family: 'none', grouping: 'cluster' })
  assert.throws(
    () => runMoveCard(root, { id: 'bug-cluster-none', status: '修就绪' }),
    /编组: cluster requires frontmatter family/,
  )

  // 2. cluster + invalid uppercase/underscore slug -> rejected
  makeClusterBug('bug-cluster-bad-slug', { family: 'Bad_Family', grouping: 'cluster' })
  assert.throws(
    () => runMoveCard(root, { id: 'bug-cluster-bad-slug', status: '修就绪' }),
    /编组: cluster requires frontmatter family/,
  )

  // 3. cluster + registered lowercase kebab-case slug -> accepted
  const clusterFile = makeClusterBug('bug-cluster-ok', { family: 'dsh-client-contract', grouping: 'cluster' })
  runMoveCard(root, { id: 'bug-cluster-ok', status: '修就绪' })
  assert.match(fs.readFileSync(clusterFile, 'utf8'), /^status: 修就绪$/m)

  // 4. solo no longer skips the class gate: `family: none` is refused at 修就绪
  makeClusterBug('bug-solo-none', { family: 'none', grouping: 'solo' })
  assert.throws(
    () => runMoveCard(root, { id: 'bug-solo-none', status: '修就绪' }),
    /family is `none`; a ready card must name its defect class/,
  )

  // 5. solo + registered slug -> accepted
  const soloFile = makeClusterBug('bug-solo-ok', { family: 'dsh-client-contract', grouping: 'solo' })
  runMoveCard(root, { id: 'bug-solo-ok', status: '修就绪' })
  assert.match(fs.readFileSync(soloFile, 'utf8'), /^status: 修就绪$/m)

  // 6. a wave-scoped slug is refused even when it is well-formed kebab-case
  makeClusterBug('bug-wave-slug', { family: 'round6-shell-guard', grouping: 'solo' })
  assert.throws(
    () => runMoveCard(root, { id: 'bug-wave-slug', status: '修就绪' }),
    /is wave-scoped; a class key names the mechanism/,
  )

  // 7. full-width colon, backticked `cluster`, and `* ` bullet still enforce family; commented cluster inside solo is ignored
  write(root, '_backlog/bugs/bug-cluster-fullwidth.md', `---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# Bug: bug-cluster-fullwidth

## 根因
r
## 修复编组
  * 编组：\`cluster\`
## 修好判据
- 永久回归: tests/fixture.spec.mjs :: r
`)
  assert.throws(
    () => moveCard(root, { id: 'bug-cluster-fullwidth', status: '修就绪' }),
    /bug-cluster-fullwidth: 修就绪 with 编组: cluster requires frontmatter family/,
  )

  const commentedSolo = write(root, '_backlog/bugs/bug-solo-commented-cluster.md', `---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: dsh-client-contract
---

# Bug: bug-solo-commented-cluster

## 根因
r
## 修复编组
<!-- - 编组: cluster -->
- 编组: solo
- 类别: dsh-client-contract
- 第几轮: 1
- 升格: none
## 修好判据
- 永久回归: tests/fixture.spec.mjs :: r
`)
  moveCard(root, { id: 'bug-solo-commented-cluster', status: '修就绪' })
  assert.match(fs.readFileSync(commentedSolo, 'utf8'), /^status: 修就绪$/m)
})

test('the recurrence gate reads the round from the ledger and refuses a third local patch', () => {
  const root = tempRoot()
  registerClass(root, 'shell-guard-parsegap')
  registerClass(root, 'placeholder-field-semantics')
  const archived = (id: string, opened: string): string => write(root, `_backlog/_archive/bugs/${id}.md`, `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: shell-guard-parsegap
---

# ${id}

## 根因

r
`)
  archived('BUG-900', '2026-12-21')
  archived('BUG-901', '2026-12-22')

  const live = (id: string, claim: string, family = 'shell-guard-parsegap', opened = '2026-12-23'): string => write(root, `_backlog/bugs/${id}.md`, `---
status: 调查中
opened: ${opened}
severity: P1
fix: none
family: ${family}
---

# ${id}

## 根因

r

${claim}

## 修好判据

- 永久回归: tests/fixture.spec.mjs :: r
`)

  // a class with no earlier card is round 1 and needs only the declared round
  const first = live('BUG-902', groupingBlock({ slug: 'placeholder-field-semantics', round: 1 }), 'placeholder-field-semantics')
  runMoveCard(root, { id: 'BUG-902', status: '修就绪' })
  assert.match(fs.readFileSync(first, 'utf8'), /^status: 修就绪$/m)

  // a declared round the ledger contradicts is a red, not a silent pass: this
  // card is the third date in its class, so round 1 is a wrong belief
  live('BUG-903', groupingBlock({ round: 1 }))
  assert.throws(
    () => runMoveCard(root, { id: 'BUG-903', status: '修就绪' }),
    /declares 第几轮 1 but the ledger says 3/,
  )

  // round 3 with 升格: none is refused outright
  live('BUG-904', groupingBlock({ round: 3, escalation: 'none', reason: 'the guard is already differential' }))
  assert.throws(
    () => runMoveCard(root, { id: 'BUG-904', status: '修就绪' }),
    /a third local patch is refused/,
  )

  // round 3 with an escalation must name an asset that exists
  live('BUG-905', groupingBlock({ round: 3, escalation: 'differential-oracle', asset: 'tests/hitl/missing.e2e.ts' }))
  assert.throws(
    () => runMoveCard(root, { id: 'BUG-905', status: '修就绪' }),
    /升格资产 "tests\/hitl\/missing\.e2e\.ts" does not exist/,
  )

  write(root, 'tests/hitl/bash-differential.e2e.ts', '// asset\n')
  const escalated = live('BUG-906', groupingBlock({ round: 3, escalation: 'differential-oracle', asset: 'tests/hitl/bash-differential.e2e.ts' }))
  runMoveCard(root, { id: 'BUG-906', status: '修就绪' })
  assert.match(fs.readFileSync(escalated, 'utf8'), /^status: 修就绪$/m)
})

test('a second-round local patch must justify itself', () => {
  const root = tempRoot()
  registerClass(root, 'untrusted-parse-bounds')
  write(root, '_backlog/_archive/bugs/BUG-910.md', `---
status: 已修
opened: 2026-12-21
severity: P1
fix: fix-910
family: untrusted-parse-bounds
---

# BUG-910

## 根因

r
`)
  const make = (id: string, claim: string): string => write(root, `_backlog/bugs/${id}.md`, `---
status: 调查中
opened: 2026-12-22
severity: P1
fix: none
family: untrusted-parse-bounds
---

# ${id}

## 根因

r

${claim}

## 修好判据

- 永久回归: tests/fixture.spec.mjs :: r
`)
  make('BUG-911', groupingBlock({ slug: 'untrusted-parse-bounds', round: 2, escalation: 'none' }))
  assert.throws(
    () => runMoveCard(root, { id: 'BUG-911', status: '修就绪' }),
    /局部补丁理由/,
  )
  const justified = make('BUG-912', groupingBlock({ slug: 'untrusted-parse-bounds', round: 2, escalation: 'none', reason: 'the parser owner is vendor-side; a matrix cannot land here' }))
  runMoveCard(root, { id: 'BUG-912', status: '修就绪' })
  assert.match(fs.readFileSync(justified, 'utf8'), /^status: 修就绪$/m)
})

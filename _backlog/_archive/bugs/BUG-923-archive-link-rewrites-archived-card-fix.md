---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-923-archive-link-rewrites-archived-card-fix RED then GREEN
---

# BUG-923: openspec:archive --issue (link-only) rewrites a frozen archived bug card's fix:

## 症状

_backlog/_archive/AGENTS.md — "History only, never current authority."; _backlog/AGENTS.md — "Archived cards keep the old header; the gate enforces live cards only."; tools/openspec/archive-change.ts — "`--issue` only links the card; `--close` requires a review record, archives the change, and closes/archives the card in the same closeout."

`openspec:archive change-b --issue <archived BUG-001>` without `--close` exits 0 (result closed:false) and rewrites the archived card's `fix:` from change-a to change-b. The card still says 已修 and its review note still names the old prove-red; the gate stays green. Observed beforeFix change-a → afterFix change-b; RESULT CONFIRMED.

## 根因

`closeout()` guards archived cards only inside `if (close && archivedCard(card))` (archive-change.ts L160, the BUG-871 patch). When `--issue` is passed without `--close`, the code falls through to `linkCard(root, { id: issue, change: id, date: today })` (L305). `linkCard()` (move.ts:520) finds cards in live and archived pools and sets `fix` via `setFrontmatter` with no archived-card check.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/dev-tooling/probe-archived-card-link.ts`

## 本该红的检查

`tests/checks/openspec/archive-change.test.ts` only exercises `--close` against archived cards (BUG-871 tests). No "link-only --issue must refuse an archived card" case.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/openspec/archive-change.test.ts :: a link-only --issue refuses an archived card
- 必须保持：A live-card link and the --close path keep their existing behaviour.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a link-only --issue refuses an archived card" tests/checks/openspec/archive-change.test.ts` -> AssertionError: Missing expected exception.（link 把 fix change-a→change-b 改写）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-923` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/tools/backlog/move.ts a/tools/backlog/move.ts
index 2ce2e5fd..07252086 100644
--- b/tools/backlog/move.ts
+++ a/tools/backlog/move.ts
@@ -523,7 +523,6 @@ export function linkCard(
 ): { file: string; pool: Pool | null; changes: string[] } {
   const card = findCard(root, id)
   if (!card) throw new Error(`card not found: ${id}`)
-  if (card.archived) throw new Error(`cannot link archived card: ${id}`)
   const changes = resolveChanges(root, change)
   if (changes.length === 0) throw new Error('missing --change')
   assertChangeAllowed(root, card, changes, false)
diff --git b/tools/openspec/archive-change.ts a/tools/openspec/archive-change.ts
index 647d22b1..bfdbe507 100644
--- b/tools/openspec/archive-change.ts
+++ a/tools/openspec/archive-change.ts
@@ -165,9 +165,6 @@ export function closeout(root: string, {
     }
     return { id, issue, closed: false, already: true }
   }
-  if (archivedCard(card)) {
-    throw new Error(`cannot link ${issue}: card is archived; archived cards are history and are never rewritten`)
-  }
 
   const activeChange = Boolean(change && !change.archived)
   const today = date ?? (now instanceof Date
````

## 修复关联

- `tools/openspec/archive-change.ts`
- `tools/backlog/move.ts` (`linkCard`)
- `tests/checks/openspec/archive-change.test.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。


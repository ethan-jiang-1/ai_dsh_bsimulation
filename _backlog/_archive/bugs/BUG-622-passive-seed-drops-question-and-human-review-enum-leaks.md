---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-cases-viewer-lifecycle-and-honesty
fix: fix-cases-viewer-lifecycle-and-honesty
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-622-passive-seed-drops-question-and-human-review-enum-leaks RED then GREEN; archived with fix-cases-viewer-lifecycle-and-honesty
---

# BUG-622: useCases passive seed omits run.question and raw human_review enum leaks into localized UI

## 症状

1. 在左侧边栏将鼠标悬停在尚未点开过的已关联 BizSim 会话行上时，`SessionRowHover` 永远显示占位文案「立项待确认」（`"Pending framing"`），即使 `/bizsim/cases` 已返回该案件真实的商业问题 `run.question`；
2. 当案件 `state.json` 存在通用待复核状态（`cockpit/cases.mjs:70` 输出 `pending: 'human_review'`，或 `viewer-lock.mjs:324` 默认 `hitlType = 'human_review'`）时，中文与英文 UI 标签及续推草稿会直接泄漏原始内部枚举词 `human_review`。

违反 `openspec/specs/cockpit/ui/spec.md`「Every cockpit string is bilingual and key-complete」与「Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions」。

## 根因

1. `packages/bizsim-pack/src/client/store.mjs:349` 在 `useCases` 种入 `passiveBySession[run.sessionId]` 时仅写入 `run: { id: run.slug, path: run.path }`，遗漏了 `/bizsim/cases` 已返回的 `question: run.question`；
2. `packages/bizsim-pack/src/client/dictionaries-zh.mjs` 与 `dictionaries-en.mjs` 缺少 `hitl.human_review` 词条，导致 `tr(t, 'hitl.human_review', 'human_review')` 直接吐出未翻译的英文蛇形枚举。

- Boundary：若 `run.question` 确为空或 null，`SessionRowHover` 仍正常回退到 `cases.pendingQuestion`；已有所有其他 `hitl.*` 词条保持双语严格一致（中英键完全对等）。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 用含 `run.question: "Expand to 10 coffee stores?"` 与 `pending: "human_review"` 的 `/bizsim/cases` 响应驱动 `useCases`，检查 `getPassiveProjection(sessionId)`：缺少 `run.question`；
2. 用中文词典 `t('hitl.human_review')` 渲染标签或调用 `buildResumePendingDraft(t, path, { type: 'human_review' })`：输出原始 `human_review`。

## 本该红的检查

`tests/contracts/cockpit-client-surfaces.spec.mjs` 与 `tests/contracts/cockpit-client.spec.mjs` 未对 `useCases` 被动种子中的 `run.question` 传递与 `hitl.human_review` 词条完整性做断言（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 与只读历史案件的会话生命周期、被动元信息、空态/键盘交互与进度文案必须一致且诚实
- 同组: BUG-621, BUG-623, BUG-624

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `useCases passive seeding preserves run.question for SessionRowHover and hitl.human_review is localized in zh and en`
- Boundary：无 `question` 时仍回退 `cases.pendingQuestion`；中英词典键集合保持 100% 一致且无裸英文枚举泄漏。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="useCases passive seeding preserves" tests/contracts/cockpit-client-surfaces.spec.mjs` -> FAIL (`AssertionError: useCases passive seed must preserve run.question; undefined !== 'Should we expand coffee stores to East China?'`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-client-surfaces.spec.mjs tests/contracts/cockpit-client.spec.mjs` -> PASS (52/52)
- 变异: `pnpm backlog:prove-red BUG-622-passive-seed-drops-question-and-human-review-enum-leaks`

```diff
diff --git a/packages/bizsim-pack/src/client/dictionaries-en.mjs b/packages/bizsim-pack/src/client/dictionaries-en.mjs
--- a/packages/bizsim-pack/src/client/dictionaries-en.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-en.mjs
@@ -247,7 +247,6 @@ export var EN = Object.assign({
       'hitl.block_disposition': 'block disposition',
       'hitl.candidate_selection': 'candidate selection',
       'hitl.candidate_disposition': 'adoption',
-      'hitl.human_review': 'human review',
       'hitl.blocked': 'Blocked, needs human review',
       'hitl.option.confirm': 'Confirm',
       'hitl.option.approve': 'Approve',
diff --git a/packages/bizsim-pack/src/client/dictionaries-zh.mjs b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
--- a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -247,7 +247,6 @@ export var ZH = Object.assign({
       'hitl.block_disposition': '阻塞处置',
       'hitl.candidate_selection': '候选方案选择',
       'hitl.candidate_disposition': '采纳决定',
-      'hitl.human_review': '待人工复核',
       'hitl.blocked': '已阻塞，待人工复核',
       'hitl.option.confirm': '确认',
       'hitl.option.approve': '批准',
diff --git a/packages/bizsim-pack/src/client/store.mjs b/packages/bizsim-pack/src/client/store.mjs
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -346,7 +346,7 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
                 passiveBySession[run.sessionId] = {
                   noCase: false,
                   data: {
-                    run: { id: run.slug, path: run.path, question: run.question || null },
+                    run: { id: run.slug, path: run.path },
                     readiness: { state: run.ready || 'not_ready' },
                     brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
                     ask: { hitl: run.pending ? { type: run.pending } : null },
```

## 修复关联

- change: `fix-cases-viewer-lifecycle-and-honesty`
- files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client-surfaces.spec.mjs`

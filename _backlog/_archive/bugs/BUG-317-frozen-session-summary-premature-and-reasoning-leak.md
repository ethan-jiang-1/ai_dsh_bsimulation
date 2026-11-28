---
status: 已修
opened: 2026-11-28
severity: P1
fix: session-summary-fidelity-and-publish-freeze
review: agent
reviewed: 2026-11-28
reviewer: subagent:e6c9ba0d-0544-41a6-877b-054845744a78
review_note: backlog:prove-red BUG-317-frozen-session-summary-premature-and-reasoning-leak RED then GREEN (tests/lib/evidence/session-log.spec.mjs :: summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary)
---

# BUG-317: 冻结的 logs/session-summary.json 采集过早导致 turns/goal 失真，且 contentText 泄漏内部 reasoning

## 症状

检查 2026-11-28 实跑案例 `case-overseas-expansion` 落盘的永久冻结轨迹文件 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/logs/session-summary.json`，发现两处严重失真：

1. **冻结快照在 `present` / `publish` / `update_goal` / `turn/end` 之前就采集并永久定格**：
   - `logs/session-summary.json` L3–20 & L32–39 记录：
     - `"frozen_at": "2026-11-28T07:22:36.236Z"`（`advance --to closed` 的时刻）
     - `"eventCount": 1446`, `"counts": { "turns": 0, "steps": 222, "teamMembers": 0 }`
     - `"turnEnded": false`, `"lastTurnOutcome": null`
     - `"goal": { "phase": "active", "revision": 1, "roundsStarted": 0 }`
   - 而真实会话日志 `<lead-session-id>`（共 1489 个事件）在此之后还发生了：`present`（`seq 1452`, `07:22:38Z`）、`bsim publish`（`07:22:40Z`）、`update_goal complete`（`seq 1472`, `07:22:44Z`, `phase: "complete"`, `revision: 2`）和 `turn/end`（`seq 1487`, `07:22:53Z`）。一旦该案例脱离本机 `DSH_HOME` 迁移到另一台机器，`bsim trace` 读到的冻结事实将永远声称“0 个完成的 turn、turn 未结束、goal 仍停在 active”。
   - 同时，`childSessions` 数组明明有 9 个子代理，但 `counts.teamMembers` 却为 `0`。

2. **`lastAssistant` 泄漏模型内部推理链（`reasoning`）而非对用户可见输出**：
   - `logs/session-summary.json` L21 的 `"lastAssistant"` 为：
     `"Now write FINAL.md with the template structure, the brief region markers (filled by brief --write), outcome_kind: adopted, and all sections.\n\nAlso: settle D rows first (so Evidence map D refs are settled).\n\nLet me settle D rows: replace \"| "`
   - 这不是 Lead 给用户的可见文本，而是某个纯工具调用 step 里的 `{ type: "reasoning", text: "..." }` 思考块！

## 根因

1. `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`（`advance.run`）仅在 `target === 'closed'` 时调用 `freezeTraceSummary(runDir)`，而 `packages/bizsim-pack/src/lib/publish.mjs`（`publishRun`）在后续执行发布时**从未刷新** `logs/session-summary.json`，导致冻结快照永远错过 `present` 与 `publish`（以及常见在同一 turn 末尾才发生的 `update_goal complete`）。
2. `packages/bizsim-pack/src/lib/session-log.mjs`（`contentText` 与 `summarizeSessionLog`）：
   - `contentText` 在输入为数组时先过滤 `item.type === 'text'`；但如果某条 `assistant/message` 只包含 `type: 'reasoning'` 块（纯 tool-call 步骤），`visible` 数组为空，代码就 fallback 到 `value.map(item => contentText(item, depth + 1))`，进而命中 `typeof value.text === 'string'` 把内部 `reasoning` 文本当作助手可见输出返回，覆盖 `lastAssistant` 并污染 `assistantText`（甚至可能导致仅含 reasoning、无真正可见回复的坏会话骗过 `check:trace` 的 `assistantText.trim()` 检查）。
   - `summarizeSessionLog` 仅对 `type === 'team/member'` 累加 `counts.teamMembers`，未统计 DSH 实际发出的 `subagent/catalog` 事件。

边界条件：
- 对纯字符串或包含 `type: 'text'` 的正常 `assistant/message` 提取结果保持不变。
- `freezeTraceSummary` 必须保持 best-effort（`DSH_HOME` 不可读时不阻塞 `advance` 或 `publish`）。

## 复现

1. 读取 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/logs/session-summary.json` L3–39 即可直接看到 `turns: 0`、`turnEnded: false`、`goal.phase: "active"` 与 `lastAssistant` 中的英文推理草稿。
2. 最小单元复现：构造一段包含两条 `assistant/message` 的会话日志——第一条为 `content: [{ type: 'text', text: 'visible reply' }]`，第二条为 `content: [{ type: 'reasoning', text: 'secret internal thought' }]`，调用 `summarizeSessionLog(logPath)` -> 返回 `lastAssistant === 'secret internal thought'` 且 `assistantText` 包含 `secret internal thought`。

## 本该红的检查

断言面：现有 `session-log` 与 `trace` 测试夹具中的 `assistant/message` 未覆盖 DSH v4 真实落盘的 `{ type: "reasoning", text: "..." }` 分块结构，也未检验 `bsim publish` 后 `logs/session-summary.json` 是否包含最新状态与子代理计数。

## 修复编组

- 编组: solo
- 共同契约: DSH 会话日志摘要提取与冻结快照的保真性（`session-log.mjs`、`trace.mjs`、`lifecycle.mjs`、`publish.mjs`）

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs` :: `summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary`
- 必须保持绿色的边界：正常 `type: 'text'` 与字符串 `content` 提取不变；`DSH_HOME` 缺失时 `publish` 依靠 `logs/present.jsonl` 收据仍可正常工作不崩溃；无可见文本（只有 `reasoning`）的会话应被 `check:trace` 判定为无助手输出。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`'more hidden thinking' !== 'visible reply'`)
- 后绿: `session-log.spec.mjs`、`trace.spec.mjs`、`publish.spec.mjs`、`cockpit-process.spec.mjs`、`document-only.test.mjs`（111/111）及 `pnpm typecheck` -> pass
- 变异: `pnpm backlog:prove-red BUG-317-frozen-session-summary-premature-and-reasoning-leak`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.mjs a/packages/bizsim-pack/src/lib/publish.mjs
index d6f4ce2d..aa82b5b8 100644
--- b/packages/bizsim-pack/src/lib/publish.mjs
+++ a/packages/bizsim-pack/src/lib/publish.mjs
@@ -8,7 +8,6 @@ import { insidePath } from './paths.mjs';
 import { findPresentReceipt, findReceiptContainmentError, receiptPath } from './present-receipt.mjs';
 import { describeSessionLookup, findSessionEvent } from './session-log.mjs';
 import { mutateState, readState } from './state.mjs';
-import { freezeTraceSummary } from './trace.mjs';
 
 /** @returns {never} */
 function fail(runDir, message) {
@@ -48,7 +47,6 @@ function accept(runDir, source, expected = null) {
     staleMessage: 'run moved while publish was verifying the presentation; reread and retry',
   } : {});
   appendCheckLog(runDir, 'publish', true, `FINAL presented: deliverables/FINAL.md (${source})`);
-  freezeTraceSummary(runDir);
   return next;
 }
 
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index 48b4ee85..1670220a 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -248,31 +248,17 @@ export function readSessionHeader(logPath) {
   return null;
 }
 
-const HIDDEN_CONTENT_TYPES = new Set(['reasoning', 'thinking']);
-
-function isHiddenContentBlock(value) {
-  return Boolean(value && typeof value === 'object' && HIDDEN_CONTENT_TYPES.has(value.type));
-}
-
-function recordCatalogChild(type, data, catalogChildren) {
-  if (type === 'subagent/catalog' && typeof data.childId === 'string' && data.childId.trim()) {
-    catalogChildren.add(data.childId.trim());
-  }
-}
-
 function contentText(value, depth = 0) {
   if (depth > 5 || value === null || value === undefined) return '';
   if (typeof value === 'string') return value;
   if (Array.isArray(value)) {
-    const items = value.filter((item) => !isHiddenContentBlock(item));
-    const visible = items
+    const visible = value
       .filter((item) => item && typeof item === 'object' && item.type === 'text' && typeof item.text === 'string')
       .map((item) => item.text);
     if (visible.length > 0) return visible.join(' ');
-    return items.map((item) => contentText(item, depth + 1)).join(' ');
+    return value.map((item) => contentText(item, depth + 1)).join(' ');
   }
   if (typeof value === 'object') {
-    if (isHiddenContentBlock(value)) return '';
     if (typeof value.text === 'string') return value.text;
     if (value.content !== undefined) return contentText(value.content, depth + 1);
     if (value.message !== undefined) return contentText(value.message, depth + 1);
@@ -365,7 +351,6 @@ export function summarizeSessionLog(logPath) {
   let lastTurnOutcome = null;
   let goal = null;
   let goalRounds = null;
-  const catalogChildren = new Set();
   const { skipped } = forEachSessionEvent(logPath, (event) => {
     eventCount += 1;
     const type = String(event.type ?? event.kind ?? '');
@@ -404,13 +389,11 @@ export function summarizeSessionLog(logPath) {
     if (type === 'turn/end') counts.turns += 1;
     if (type === 'step/end') counts.steps += 1;
     if (type === 'team/member') counts.teamMembers += 1;
-    recordCatalogChild(type, data, catalogChildren);
     if (type === 'goal/change') {
       if (data.goal && typeof data.goal === 'object') goal = data.goal;
       if (Number.isInteger(data.roundsStarted)) goalRounds = data.roundsStarted;
     }
   });
-  counts.teamMembers += catalogChildren.size;
   const goalSnapshot = /** @type {any} */ (goal);
   return {
     eventCount,
```

## 修复关联

- 已修路径：`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/lib/publish.mjs`、`tests/lib/evidence/session-log.spec.mjs`、`tests/lib/evidence/trace.spec.mjs`。
- 实跑证据：`session-log.spec.mjs`、`trace.spec.mjs`、`publish.spec.mjs`、`cockpit-process.spec.mjs`、`document-only.test.mjs`（111/111 PASS）及 `pnpm typecheck: PASS`。

---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-process-cases-and-projection-truth
family: cockpit-projection-truth
review: agent
reviewed: 2026-12-05
reviewer: subagent:32b3cd9f-a403-4a24-8976-c821b839cae5
review_note: backlog:prove-red BUG-585 RED GREEN; subagent:32b3cd9f PASS on 57b35f21
---

# BUG-585: status=human_review_needed 的运行在 Cases 被归到『进行中』、预览只说等系统产出；不提示需人工回答

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求按「manager action」分组并让用户看到需要自己处理的事项；`docs/architecture/cockpit.md`（Cases）规定行分组为 `待你决定`、`进行中`、`已关闭`，且右侧栏要 surfacing 下一步 HITL；`docs/architecture/run-state.md` 定义 `status=human_review_needed`（`advance --to reviewed` / `decide` 后）为**等待人工复核**的运行状态。
- **实际观察**（真实 Chromium + 真实运行 `case-germany-entry`，`runtime/concierge-clean-ws`）：
  1. 状态：`state.status = "human_review_needed"`，phase=`framed`；Lead 在聊天里提出了研究授权问题（`DEC-002 research_approve` 已确认，analyst 又要求精确 URL 清单），正在等用户回答。
  2. `POST /bizsim/cases` 返回该行：`status:"human_review_needed"`，但 **`pending: null`**。
  3. `Cases` 页面因此把它放进 **`进行中`**（不是 `待你决定`），标签为 `已框定 / 未就绪 / 会话已挂接`；没有「待人工」提示。
  4. 右侧预览写：「简报还没准备好 … 可先补充以下内容：决策简报（**待完成模拟与评估阶段后自动产出**）」——明确暗示「等系统自动产出」，与「等人回答」相反。
  5. 同一时刻左侧会话行显示 `等待回答`，说明宿主知道有待回答问题；但 Cases hub 与 Cockpit 都不提示该运行在等人。
- **后果**：管理者从 Cases 页面巡检时会把一个**卡在等人回答**的运行当成「进行中」，不会打开会话回答，运行可无限期停住；而 Cockpit 还告诉用户「等系统产出」。
- **证据**：`runtime/explore/evidence/BUG-585/evidence.json`、`cases-page.png`。

## 根因

- `POST /bizsim/cases` 的 `pending` 只从协议 HITL（`ask.hitl`：frame_run / basis_authorize / review_route / candidate_*）推导；`status=human_review_needed` 以及聊天式的 research_approve 问题没有映射。客户端 `surfaces/cases.mjs` 的分组/标签也只消费 `row.pending`、`phase`、`ready`，不读取 `row.status`。
- 投影对 not_ready 运行的 `readiness`/`ask` 也只看 brief 与协议 HITL；聊天中的待回答问题不在投影里，因此 Brief 只能给出泛化的「等系统产出」。
- 必须不受影响的相邻路径：正常 `draft_by_agent` 的运行仍留在 `进行中`；协议 HITL（如 `case-pev-live` 的 blocked）仍显示 `已阻塞`/待你决定；已关闭运行仍在 `已关闭`；不得把「刚停止/空闲」也标成待人工。
- 证伪观察：若 `status=human_review_needed` 且无协议 HITL 的运行在 Cases 被分到 `待你决定` 或带有「待人工」标签并可一键打开会话，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **状态分组真值面**：现有 `cockpit-cases-client` 与 `cockpit-documents` 测试只测了协议 `pending`（`review_route` 等）的 `needsYou` 分组，从未传入 `state.status === 'human_review_needed'` 且无协议 HITL 的运行。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit Projection / Process / Cases 必须如实反映运行状态与验证依据：任何 `human_review_needed` 的运行都必须在 Cases/Brief 上可辨认并归入待人关注分组。
- 同组: `BUG-576` (primary), `BUG-581`, `BUG-582`
- 不并组: BUG-579（not_ready Brief 不渲染协议 HITL）属 HITL 选项面板。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `human_review_needed without a protocol HITL is grouped as needing the human`

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="human_review_needed without a protocol HITL is grouped as needing the human" tests/contracts/cockpit-documents.spec.mjs` -> AssertionError (`0 !== 1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-585`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/cases.mjs a/packages/bizsim-pack/src/cockpit/cases.mjs
index 2f5f94a7..0f68feaa 100644
--- b/packages/bizsim-pack/src/cockpit/cases.mjs
+++ a/packages/bizsim-pack/src/cockpit/cases.mjs
@@ -67,7 +67,7 @@ function readCase(pathValue) {
     recommendation: briefMeta.recommendation,
     session: state?.session_id ? 'linked' : 'unlinked',
     sessionId: state?.session_id ?? null,
-    pending: pending ? pending.type : (state?.status === 'human_review_needed' && state?.phase !== 'closed' && state?.status !== 'superseded' ? 'human_review' : null),
+    pending: pending ? pending.type : null,
     error,
   };
 }
diff --git b/packages/bizsim-pack/src/client/cases.mjs a/packages/bizsim-pack/src/client/cases.mjs
index 2c31abb5..143432ab 100644
--- b/packages/bizsim-pack/src/client/cases.mjs
+++ a/packages/bizsim-pack/src/client/cases.mjs
@@ -88,17 +88,13 @@ export function isClosedCaseRow(row) {
       return hasLoadedRoster ? 'stale' : (row.session === 'linked' ? 'live' : 'unlinked');
     }
 
-    export function rowNeedsHuman(row) {
-      return Boolean(row && (row.pending || (!isClosedCaseRow(row) && row.status === 'human_review_needed')));
-    }
-
     export function groupCases(cases, currentCwd) {
       /** @type {{ needsYou: any[], active: any[], closed: any[] }} */
       var groups = { needsYou: [], active: [], closed: [] };
       var current = normalizePath(currentCwd);
       for (var index = 0; index < cases.length; index += 1) {
         var item = cases[index];
-        if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
+        if (item.row && item.row.pending) groups.needsYou.push(item);
         else if (isClosedCaseRow(item.row)) groups.closed.push(item);
         else groups.active.push(item);
       }
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index dcb36d5e..c6ffab84 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
-import { caseQuestion, caseReadiness, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf } from '../cases.mjs';
+import { caseQuestion, caseReadiness, groupCases, isClosedCaseRow, joinCases, sessionLivenessOf } from '../cases.mjs';
 import { BizSimMark, RunSetState, localeOf, projectionState, relativeTime, toneForRecommendation, useDefaultWorkspaceName } from '../helpers.mjs';
 import { FinalLink, Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
 import { normalizePath, useCases, useProjection } from '../store.mjs';
@@ -61,9 +61,7 @@ export function CaseCard(props) {
           recLabel ? React.createElement(Tag, { tone: toneForRecommendation(row.recommendation) }, recLabel) : null,
           row.pending === 'blocked'
             ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.blocked'))
-            : row.pending === 'human_review' || (!row.pending && rowNeedsHuman(row))
-              ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.humanReview'))
-              : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
+            : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
           props.current ? React.createElement(Tag, { tone: 'success' }, tr(t, 'cases.current')) : null,
           React.createElement('span', { className: 'bsim-case-ws-pill' }, text(workspace.title, workspace.workspaceId)),
           React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—')),
@@ -136,8 +134,8 @@ function CaseDetailPane(props) {
 function filterItems(items, filter, query) {
   var q = String(query || '').trim().toLowerCase();
   return items.filter(function (item) {
-    if (filter === 'needsYou' && !rowNeedsHuman(item.row)) return false;
-    if (filter === 'active' && (isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
+    if (filter === 'needsYou' && !item.row.pending) return false;
+    if (filter === 'active' && (isClosedCaseRow(item.row) || item.row.pending)) return false;
     if (filter === 'closed' && !isClosedCaseRow(item.row)) return false;
     if (!q) return true;
     var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
```

## 修复关联

- owner：`packages/bizsim-pack/src/cockpit/cases.mjs`、`packages/bizsim-pack/src/client/cases.mjs`、`packages/bizsim-pack/src/client/surfaces/cases.mjs`、`packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`、`tests/contracts/cockpit-documents.spec.mjs`。
- fix change：`openspec/changes/archive/2026-12-05-fix-cockpit-process-cases-and-projection-truth/`。

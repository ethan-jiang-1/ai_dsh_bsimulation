---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-cases-hub-errors-empty-and-doc-nav
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-634: Cases groups unreadable rows under Active and fires 400 projection losing artifact attribution in preview

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中，当工作区包含损坏的案件（如损坏的 `state.json` 或 `decisions/DECISIONS.md`）：
1. 「案件」（Cases Hub）把损坏案件错误归入「进行中」（`active`）分组并在「进行中」筛选下显示；
2. 用户点击该损坏卡片展开右侧预览（`CaseDetailPane`）时，客户端仍对损坏路径发起 `GET /bizsim/projection?run=...` 请求触发后端返回 HTTP 400（在 `bizsim-host.jsonl` 产生 `cockpit.error` WARN），随后详情窗格标题硬退化成错误的默认占位「立项待确认」且只显示泛化的「暂时读不到这个案件，请稍后重试」，彻底丢失卡片上原本已归因的 `state.json` vs `decisions/DECISIONS.md` 具体错误原因。

违反 `openspec/specs/cockpit/ui/spec.md`「Cases hub lists, groups, previews, and opens cases read-only」（attribute unreadable `DECISIONS.md` vs `state.json` / group by manager action）。

## 根因

- Trigger：`Cases` 列表包含 `row.error` 非空的损坏案件行，或用户点击该行展开 `CaseDetailPane`。
- Mechanism：
  1. `packages/bizsim-pack/src/client/cases.mjs`（`groupCases`）只有 `needsYou` / `active` / `closed` 三组，未将 `row.error` 单独分出，`active` 兜底收容了损坏行；`surfaces/cases.mjs`（`filterItems`）也未在 `active`/`needsYou`/`closed` 筛选中排除 `row.error`；
  2. `CaseDetailPane`（`surfaces/cases.mjs`）无条件传 `selected.row.path` 给 `useProjection(key)` 导致必发 400 请求，且未在 `!p` 前先检查 `selected.row.error` 归因具体损坏文件。
- Owner：`packages/bizsim-pack/src/client/cases.mjs`、`packages/bizsim-pack/src/client/surfaces/cases.mjs`、`packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`。
- Boundary：健康案件分组（`needsYou`/`active`/`closed`）与正常预览完全不变；`CaseCard` 与 `CaseDetailPane` 对 `DECISIONS.md` 与 `state.json` 损坏均准确归因。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在工作区放置损坏的 `state.json` 或 `decisions/DECISIONS.md` 案件，打开 `Cases`；
2. 观察损坏案件位于「进行中」分组，且点击展开预览时发出 `GET /bizsim/projection` 400 请求并显示泛化文案。

## 本该红的检查

`tests/lib/cockpit/reachability.spec.mjs` 仅检查了 `CaseCard` 对损坏文件的归因文案，未检查 `groupCases` 对损坏案件的分组以及 `CaseDetailPane` 的归因与避免 HTTP 400 请求（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 的错误归因、移动端错误反馈、零案件空态与文档跳转导航必须在所有视口与状态下保持诚实、清晰且不报错
- 同组: BUG-633, BUG-635, BUG-636

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: Cases isolates unreadable cases from Active and CaseDetailPane attributes failing artifact without firing HTTP 400 projection
- Boundary：健康案件三态分组不变；`state.json` 与 `decisions/DECISIONS.md` 损坏均在卡片与详情窗格中准确归因。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "Cases isolates unreadable cases from Active and CaseDetailPane attributes failing artifact without firing HTTP 400 projection" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`expected ['case-good', 'case-bad-state'] to deeply equal ['case-good']`)
- 后绿: 同一 Vitest 命令 -> PASS (`tests 1, pass 1, fail 0`)
- 变异: `pnpm backlog:prove-red BUG-634-cases-unreadable-misgrouped-and-preview-loses-attribution`

```diff
--- a/packages/bizsim-pack/src/client/cases.mjs
+++ b/packages/bizsim-pack/src/client/cases.mjs
@@ -98,25 +98,17 @@
       return hasLoadedRoster ? 'stale' : (row.session === 'linked' ? 'live' : 'unlinked');
     }
 
-    export function unreadableRowHint(t, row) {
-      var err = row && row.error ? String(row.error) : '';
-      return /^decisions\/DECISIONS\.md:/i.test(err)
-        ? tr(t, 'cases.unreadableDecisionsHint')
-        : tr(t, 'cases.unreadableHint');
-    }
-
     export function rowNeedsHuman(row) {
       return Boolean(row && (row.pending || (!isClosedCaseRow(row) && row.status === 'human_review_needed')));
     }
 
     export function groupCases(cases, currentCwd) {
-      /** @type {{ needsYou: any[], active: any[], closed: any[], unreadable: any[] }} */
-      var groups = { needsYou: [], active: [], closed: [], unreadable: [] };
+      /** @type {{ needsYou: any[], active: any[], closed: any[] }} */
+      var groups = { needsYou: [], active: [], closed: [] };
       var current = normalizePath(currentCwd);
       for (var index = 0; index < cases.length; index += 1) {
         var item = cases[index];
-        if (item && item.row && item.row.error) groups.unreadable.push(item);
-        else if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
+        if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
         else if (isClosedCaseRow(item.row)) groups.closed.push(item);
         else groups.active.push(item);
       }
--- a/packages/bizsim-pack/src/client/dictionaries-en.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-en.mjs
@@ -291,7 +291,6 @@
       'cases.needsYou': 'Needs you',
       'cases.active': 'In progress',
       'cases.closed': 'Closed',
-      'cases.unreadableGroup': 'Unreadable',
       'cases.pending': 'Needs you',
       'cases.humanReview': 'Needs human review',
       'cases.blocked': 'Blocked',
--- a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -291,7 +291,6 @@
       'cases.needsYou': '待你决定',
       'cases.active': '进行中',
       'cases.closed': '已关闭',
-      'cases.unreadableGroup': '无法读取',
       'cases.pending': '待你决定',
       'cases.humanReview': '待人工复核',
       'cases.blocked': '已阻塞',
--- a/packages/bizsim-pack/src/client/surfaces/case-card.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/case-card.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton } from '../dsh-primitives.mjs';
-import { caseQuestion, rowNeedsHuman, unreadableRowHint } from '../cases.mjs';
+import { caseQuestion, rowNeedsHuman } from '../cases.mjs';
 import { BizSimMark, localeOf, relativeTime, toneForRecommendation } from '../helpers.mjs';
 import { Tag } from '../primitives.mjs';
 import { text, tr } from '../style.mjs';
@@ -32,7 +32,9 @@
     ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
     : { className: cls };
   if (row.error) {
-    var errorHint = unreadableRowHint(t, row);
+    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
+      ? tr(t, 'cases.unreadableDecisionsHint')
+      : tr(t, 'cases.unreadableHint');
     return React.createElement('div', cardProps,
       React.createElement('p', { className: 'bsim-case-question-title', title: String(row.error) }, errorHint),
       React.createElement('div', { className: 'bsim-case-head' },
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -3,7 +3,7 @@
 import { React } from '../react.mjs';
 import { classifyPickerError, createLatestAction, resolvePickerTimeoutMs } from '../async-guard.mjs';
 import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
-import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf, unreadableRowHint } from '../cases.mjs';
+import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf } from '../cases.mjs';
 import { RunSetState, projectionState, useDefaultWorkspaceName } from '../helpers.mjs';
 import { isDshDefaultWorkspacePath } from './intake-actions.mjs';
 import { CaseCard, CasesNavIcon } from './case-card.mjs';
@@ -13,19 +13,10 @@
 import { fill, text, tr } from '../style.mjs';
 import { briefDocument, briefNotReady } from './brief.mjs';
 
-function unreadableDetailBody(t, row) {
-  return React.createElement(StateBox, { error: true },
-    React.createElement('div', null, unreadableRowHint(t, row)),
-    row && row.error
-      ? React.createElement('p', { className: 'bsim-note bsim-note--muted', style: { marginTop: 6 } }, String(row.error))
-      : null);
-}
-
 function CaseDetailPane(props) {
   var t = props.t;
   var selected = props.selected;
-  var rowError = selected && selected.row && selected.row.error ? String(selected.row.error) : '';
-  var key = selected && !rowError ? selected.row.path : null;
+  var key = selected ? selected.row.path : null;
   var view = useProjection(key);
   if (!selected) return null;
   var docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null;
@@ -36,30 +27,25 @@
       : undefined);
   var p = view.data;
   var state = projectionState(view);
-  var body = rowError
-    ? unreadableDetailBody(t, selected.row)
-    : view.loading && !p
-      ? React.createElement(Skeleton, null)
-      : state.kind === 'run-set'
-        ? React.createElement(RunSetState, { t: t, workspace: state.workspace, runSet: selected.row.path })
-        : state.kind === 'no-case'
-          ? React.createElement(StateBox, null, React.createElement('div', null, tr(t, 'brief.noCase')), React.createElement('div', null, tr(t, 'brief.noCaseHint')))
-          : !p
-            ? React.createElement(StateBox, { error: true }, tr(t, 'brief.error'))
-            : p.legacy
-              ? React.createElement(StateBox, null,
-                React.createElement('div', null, tr(t, 'brief.legacy')),
-                React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: openDetailDocument, label: tr(t, 'brief.final') }))
-              : p.readiness && p.readiness.state === 'not_ready'
-                ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument })
-                : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument });
-  var detailTitle = rowError
-    ? text(selected.row.slug, tr(t, 'cases.unreadable'))
-    : caseQuestion(t, selected.row.question);
+  var body = view.loading && !p
+    ? React.createElement(Skeleton, null)
+    : state.kind === 'run-set'
+      ? React.createElement(RunSetState, { t: t, workspace: state.workspace, runSet: selected.row.path })
+      : state.kind === 'no-case'
+        ? React.createElement(StateBox, null, React.createElement('div', null, tr(t, 'brief.noCase')), React.createElement('div', null, tr(t, 'brief.noCaseHint')))
+        : !p
+          ? React.createElement(StateBox, { error: true }, tr(t, 'brief.error'))
+          : p.legacy
+            ? React.createElement(StateBox, null,
+              React.createElement('div', null, tr(t, 'brief.legacy')),
+              React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: openDetailDocument, label: tr(t, 'brief.final') }))
+            : p.readiness && p.readiness.state === 'not_ready'
+              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument })
+              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
       React.createElement('div', { style: { minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' } },
-        React.createElement('div', { className: 'bsim-case-question-title', style: { marginBottom: 4 }, title: text(selected.row.slug, '') || undefined }, detailTitle),
+        React.createElement('div', { className: 'bsim-case-question-title', style: { marginBottom: 4 }, title: text(selected.row.slug, '') || undefined }, caseQuestion(t, selected.row.question)),
         props.showWorkspace
           ? React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
             React.createElement('span', { className: 'bsim-case-ws-pill' }, text(selected.workspace.title, selected.workspace.workspaceId)))
@@ -76,10 +62,9 @@
 function filterItems(items, filter, query) {
   var q = String(query || '').trim().toLowerCase();
   return items.filter(function (item) {
-    var hasRowError = Boolean(item.row && item.row.error);
-    if (filter === 'needsYou' && (hasRowError || !rowNeedsHuman(item.row))) return false;
-    if (filter === 'active' && (hasRowError || isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
-    if (filter === 'closed' && (hasRowError || !isClosedCaseRow(item.row))) return false;
+    if (filter === 'needsYou' && !rowNeedsHuman(item.row)) return false;
+    if (filter === 'active' && (isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
+    if (filter === 'closed' && !isClosedCaseRow(item.row)) return false;
     if (!q) return true;
     var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
     return hay.indexOf(q) >= 0;
@@ -373,8 +358,7 @@
       filtered.length === 0 ? React.createElement(StateBox, null, tr(t, 'cases.noMatches')) : null,
       renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou),
       renderGroup('active', tr(t, 'cases.active'), groups.active),
-      renderGroup('closed', tr(t, 'cases.closed'), groups.closed),
-      renderGroup('unreadable', tr(t, 'cases.unreadableGroup'), groups.unreadable)));
+      renderGroup('closed', tr(t, 'cases.closed'), groups.closed)));
   return React.createElement('section', {
     className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''), 'aria-label': tr(t, 'cases.title'),
     onKeyDown: function (event) { if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null); },
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/case-card.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`

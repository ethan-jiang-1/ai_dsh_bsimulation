---
status: 已修
opened: 2026-12-06
severity: P1
fix: fix-pending-question-commercial-headline
family: none
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: backlog:prove-red BUG-599-pending-question-leaks-raw-slug-in-cockpit RED then GREEN
---

# BUG-599: 立项待确认案件在右栏、进度条与决策台回退为原始 case-* 目录名

## 症状

违反 UX v8 `desk-commercial-language-and-closures`（AC4 / `openspec/specs/cockpit/ui/spec.md`：`commercial headlines over raw case-* slugs`）与 `Cases` 页已对齐的商业语义显示。

在真实 DSH Web 页面打开尚处于 `H0` 待确认（`RUN.md` 问题尚未确认、为 `(H0 pending)`）的案件（如 `case-notready` / `case-intake`）时：
- 在「案件」列表页（`Cases`）：卡片显示商业人话 **`立项待确认`**（`cases.pendingQuestion`）。
- 点开该案件进入工作区后（实际观察到的实时页面截图）：
  - 右栏 `CockpitHub` 顶栏显示：`BizSim  压力测试 · case-notready`
  - 输入卡上方 `CaseProgressDock` 显示：`case-notready  未就绪  立项确认`
  - 若切换到 `DecisionView`，顶部同样退回原始 `case-notready` 目录名，而非「立项待确认」。

## 根因

- **Trigger**：案件 `RUN.md` 尚无已确认的商业问题（`readQuestionSafe(runDir)` 返回 `'(H0 pending)'` 或空）。
- **Mechanism**：[packages/bizsim-pack/src/cockpit/projection.mjs](../../packages/bizsim-pack/src/cockpit/projection.mjs) 将 `rawQuestion === '(H0 pending)'` 规范化为 `run.question = null`，而客户端只有 [packages/bizsim-pack/src/client/cases.mjs](../../packages/bizsim-pack/src/client/cases.mjs) 的 `caseQuestion(t, q)` 将空值 / `'(H0 pending)'` 映射为 `tr(t, 'cases.pendingQuestion')`（「立项待确认」）。[cockpit-hub.mjs](../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs)（`caseLabel`）、[ambient.mjs](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs)（`caseHeadline`）与 [decision-studio.mjs](../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs) 全部只判断 `p.run.question.trim()`，为空时直接回退为 `p.run.id`（原始 `case-*` 目录名）。
- **Boundary**：已填写商业问题的案件继续优先展示 `p.run.question`（`title` 悬停保留 `p.run.id`）；未绑定案件或无 `p.run` 状态继续展示空态提示，不影响 `projection.mjs` 只读契约（`run.question` 仍可保持 `null` 或由客户端共享 `caseQuestion` 兜底，但需注意已有 `cockpit.e2e.mjs` 对 `run.question` 断言的兼容性）。
- **Falsifier**：打开 `case-notready`（`RUN.md` 无已确认问题）进入活跃会话，若右栏顶栏或 `CaseProgressDock` 仍出现 `case-notready` 主标题而非 `立项待确认` / `Pending H0 confirmation`，即证实缺陷仍存在。

## 复现

1. 在包含 `case-notready`（`RUN.md` 含 `(H0 pending)` 或未填问题）的工作区启动 DSH Web。
2. 在「案件」列表观察该案件标题显示为「立项待确认」。
3. 打开该案件后，观察右栏顶栏出现 `压力测试 · case-notready`、输入卡上方进度条出现 `case-notready`，均暴露内部目录 slug。

## 本该红的检查

- **缺失面（断言 / 用例）**：`tests/contracts/cockpit-client.spec.mjs` 仅用手工构造的 `run: { id: 'case-alpha', question: 'Should Alpha...' }` 测试商业标题优先逻辑，未覆盖 `run.question === null`（`H0` 尚待确认的真实 `case-notready` 投影）场景。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 与 BUG-595/BUG-596/BUG-597/BUG-598/BUG-600/BUG-601 分属不同契约家族。
- rejected 检查: R-037（不改只读投影契约）、R-042（复用双语字典 `cases.pendingQuestion`，悬停 `title` 保留内部 slug）、R-043（走 rolldown 构建）。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: pending-H0 cases display commercial pendingQuestion instead of raw case-* slug across CockpitHub, ambient surfaces, and DecisionView
- Boundary：已有明确商业问题的案件优先显示 `run.question` 并把 `run.id` 放在 `title` 悬停提示；`projection.mjs` 对无问题案件的行为不破坏现有 `cockpit.e2e.mjs`。

## 红绿证据

- 先红: 修复前渲染 `run.question === null` 的 `case-notready` 时，`CockpitHub`/`CaseProgressDock`/`SessionHeaderChip`/`DeliverableTurnCard`/`DecisionView` 均输出 `case-notready` 而未显示 `立项待确认`
- 后绿: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "pending-H0 cases display commercial pendingQuestion" tests/contracts/dsh-whole-client.vitest.ts` -> `1 passed`；`tests/contracts/cockpit-surface-parity.spec.mjs` -> `1/1 pass`
- 变异: `pnpm backlog:prove-red BUG-599-pending-question-leaks-raw-slug-in-cockpit`

```diff
diff --git b/packages/bizsim-pack/src/client/cases.mjs a/packages/bizsim-pack/src/client/cases.mjs
index d398912a..74db85b6 100644
--- b/packages/bizsim-pack/src/client/cases.mjs
+++ a/packages/bizsim-pack/src/client/cases.mjs
@@ -11,9 +11,8 @@ export function caseReadiness(t, ready) {
     }
 
     export function caseQuestion(t, question) {
-      var q = typeof question === 'string' ? question.trim() : '';
-      if (!q || q === '(H0 pending)') return tr(t, 'cases.pendingQuestion');
-      return q;
+      if (!question || question === '(H0 pending)') return tr(t, 'cases.pendingQuestion');
+      return question;
     }
 
     function isEmptyDefaultBsimWorkspace(pathValue, row) {
diff --git b/packages/bizsim-pack/src/client/primitives.mjs a/packages/bizsim-pack/src/client/primitives.mjs
index 7e728049..37a332e0 100644
--- b/packages/bizsim-pack/src/client/primitives.mjs
+++ a/packages/bizsim-pack/src/client/primitives.mjs
@@ -106,7 +106,7 @@ export function Tag(props) {
         React.createElement('div', { className: 'bsim-header-id' },
           React.createElement(BizSimMark, { size: 16 }),
           React.createElement('strong', { className: 'bsim-header-title', style: SHELL.headerTitle }, props.title),
-          props.level ? React.createElement('span', { className: 'bsim-header-level', title: props.levelTitle || undefined }, props.level) : null,
+          props.level ? React.createElement('span', { className: 'bsim-header-level' }, props.level) : null,
           props.readiness ? React.createElement(Tag, { tone: props.readiness.tone }, props.readiness.label) : null),
         React.createElement('div', { className: 'bsim-header-meta' },
           asOf ? React.createElement('time', { className: 'bsim-time', dateTime: props.asOf, title: props.asOf }, asOf) : null,
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 9e1fe68d..aeb24dee 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -2,7 +2,6 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshMenuSurface, DshStateDot, DshTag, usePopoverDismiss } from '../dsh-primitives.mjs';
-import { caseQuestion } from '../cases.mjs';
 import { BizSimMark, openCockpitTab, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
 import { deriveCaseViewModel } from '../view-model.mjs';
 import { cwdKey, hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
@@ -33,9 +32,10 @@ function stepLabel(t, stepId) {
   return tr(t, 'phase.' + stepId, stepId);
 }
 
-function caseHeadline(t, p, fallback) {
-  if (p && p.run) return caseQuestion(t, p.run.question);
-  return fallback || '';
+function caseHeadline(p, fallback) {
+  var q = p && p.run && typeof p.run.question === 'string' ? p.run.question.trim() : '';
+  if (q) return q;
+  return text(p && p.run ? p.run.id : '', fallback);
 }
 
 onStoreReset(resetAmbientState);
@@ -156,7 +156,7 @@ export function SessionHeaderChip(props) {
     React.createElement(DshTag, { tone: summary.tone }, summary.label)),
     menuOpen
       ? React.createElement(DshMenuSurface, { className: 'bsim-header-popover' },
-        React.createElement('div', { className: 'bsim-popover-meta', title: text(p.run.id, '') }, caseHeadline(t, p, '')),
+        React.createElement('div', { className: 'bsim-popover-meta', title: text(p.run.id, '') }, caseHeadline(p, '')),
         React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('brief'); } }, tr(t, 'ambient.openBrief')),
         React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('process'); } }, tr(t, 'ambient.openProcess')),
         React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('settings'); } }, tr(t, 'ambient.openSettings')))
@@ -195,7 +195,7 @@ export function CaseProgressDock(props) {
           React.createElement(BizSimMark, { size: 14 }),
           React.createElement(DshTag, { tone: 'neutral' }, tr(t, 'ambient.readonlyTag')),
           pendingHitlLabel ? React.createElement(DshTag, { tone: 'warn' }, pendingHitlLabel) : null,
-          React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(t, p, tr(t, 'tab.title')))),
+          React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(p, tr(t, 'tab.title')))),
         React.createElement('div', { className: 'bsim-dock-actions' },
           vm.canResumeInChat
             ? React.createElement(DshButton, {
@@ -225,7 +225,7 @@ export function CaseProgressDock(props) {
     React.createElement('div', { className: 'bsim-dock-head' },
       React.createElement('span', { className: 'bsim-dock-title' },
         React.createElement(BizSimMark, { size: 14 }),
-        React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(t, p, tr(t, 'tab.title'))),
+        React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(p, tr(t, 'tab.title'))),
         React.createElement(DshTag, { tone: summary.tone }, summary.label),
         hitl ? React.createElement(DshTag, { tone: 'warn' }, hitl) : null),
       React.createElement('div', { className: 'bsim-dock-actions' },
@@ -296,7 +296,7 @@ export function DeliverableTurnCard(props) {
   return React.createElement('div', { className: 'bsim-turn-card' },
     React.createElement('div', { className: 'bsim-turn-meta' },
       React.createElement(BizSimMark, { size: 14 }),
-      React.createElement('strong', { title: text(p.run.id, '') }, tr(t, 'ambient.deliverable') + ' · ' + caseHeadline(t, p, '')),
+      React.createElement('strong', { title: text(p.run.id, '') }, tr(t, 'ambient.deliverable') + ' · ' + caseHeadline(p, '')),
       React.createElement(DshTag, { tone: summary.tone }, summary.label)),
     React.createElement('div', { className: 'bsim-dock-actions' },
       props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
diff --git b/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs a/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
index 232380db..bca364fd 100644
--- b/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
@@ -2,7 +2,6 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshSegmentedTabs } from '../dsh-primitives.mjs';
-import { caseQuestion } from '../cases.mjs';
 import { toneForReadiness } from '../helpers.mjs';
 import { SurfaceHeader } from '../primitives.mjs';
 import { CockpitShell } from '../shell.mjs';
@@ -56,7 +55,9 @@ export function CockpitHub(props) {
   var proj = useProjection(cwdKey(props, cwd));
   var p = proj.data;
   var level = p && p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
-  var caseLabel = p && p.run ? caseQuestion(t, p.run.question) : null;
+  var caseLabel = p && p.run
+    ? (typeof p.run.question === 'string' && p.run.question.trim() ? p.run.question.trim() : p.run.id)
+    : null;
   var readiness = p && p.readiness && p.readiness.state
     ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
     : null;
@@ -93,7 +94,6 @@ export function CockpitHub(props) {
       t: t,
       title: tr(t, 'tab.title'),
       level: [level, caseLabel].filter(Boolean).join(' · ') || null,
-      levelTitle: p && p.run ? p.run.id : undefined,
       readiness: readiness,
       asOf: p && p.run ? p.run.as_of : null,
       locale: props.locale,
diff --git b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
index 0cf0e80a..e90d185c 100644
--- b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -2,7 +2,6 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshHoverCardGroup, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
-import { caseQuestion } from '../cases.mjs';
 import { RunSetState, localeOf, nextStepLabel, relativeTime, toneForRecommendation } from '../helpers.mjs';
 import { deriveCaseViewModel } from '../view-model.mjs';
 import { AskOptions, EvidenceFooter, FinalLink, Meter, Paragraph, Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
@@ -178,7 +177,7 @@ export function decisionDocument(props) {
     React.createElement('div', { className: 'bsim-studio-topbar' },
       React.createElement('div', { className: 'bsim-studio-titlewrap' },
         React.createElement('strong', { title: text(p.run && p.run.id, '') || undefined },
-          tr(t, 'view.decision') + ' · ' + (p.run ? caseQuestion(t, p.run.question) : '')),
+          tr(t, 'view.decision') + ' · ' + text(p.run && typeof p.run.question === 'string' && p.run.question.trim() ? p.run.question.trim() : (p.run && p.run.id), '')),
         React.createElement('time', { className: 'bsim-note', dateTime: asOf || undefined, title: asOf || undefined, style: { margin: 0 } }, tr(t, 'brief.updated') + ' ' + asOfText)),
       React.createElement('div', { className: 'bsim-studio-actions' },
         React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: vm.finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }),
```

## 修复关联

- Fix change: `openspec/changes/archive/2026-12-06-fix-pending-question-commercial-headline`
- 单一商业标题格式化：`packages/bizsim-pack/src/client/cases.mjs`（`caseQuestion`）
- `packages/bizsim-pack/src/client/primitives.mjs`（`SurfaceHeader` `levelTitle`）
- `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/dsh-whole-client.vitest.ts`
- `tests/contracts/cockpit-surface-parity.spec.mjs`

---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-565-recorded-decision-badge-never-renders-in-brief-or-studio RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-565: 简报与 Decision Studio 传入 brief.ask 遗漏 projection.ask.recorded，导致「✓ 已记录」人类拍板徽章永不显示

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Ask options："the sidebar ask lists every option's label and consequence, tags the recommended and recorded ones..."）与 `packages/bizsim-pack/src/client/helpers.mjs:44` / `primitives.mjs:132` 规定已落账的人类拍板选项必须在简报与 Decision Studio 中展示 `✓ 已记录`（`✓ Recorded`）徽章。
- **实际观察**（核对真实 `/bizsim/projection` 响应与 `briefDocument` / `decisionDocument` 渲染输出）：
  - 宿主 `cockpit/projection.mjs:526-532` 将已记录的人类决策 `recorded` 挂在顶层 **`p.ask.recorded`**（例如真实 `case-rich` 返回 `p.ask.recorded = { option: "adopt", owner: "operator", note: "" }`），而 `p.brief.ask` 来自原始 `DECISION.json`，永远不含 `recorded` 字段。
  - 但 `surfaces/brief.mjs:221,304` 与 `surfaces/decision-studio.mjs:137,253` 均写成 `var ask = b.ask || {};` 并将其传给 `<AskOptions ask={ask} />`。
  - 结果：`ask.recorded` 在两个主决策界面上恒为 `undefined`，`✓ 已记录` / `✓ Recorded` 徽章**永远不会渲染**，决策者无法在「你的决定」选项列表中看到哪个方案已经被正式拍板记录。

## 根因

- **Trigger**：任意已记录人类决策（`decisions/DECISIONS.md` 含 `candidate_disposition` 记录，从而 `projection.ask.recorded` 非空）的案件在右栏 `Brief` 或主区 `Decision Studio` 渲染。
- **Mechanism**：`surfaces/brief.mjs`（`briefDocument`）与 `surfaces/decision-studio.mjs`（`decisionDocument`）从 `p.brief.ask` 取值传给 `AskOptions`，绕过了宿主投影合成并携带 `recorded` 状态的 `p.ask`，导致 `helpers.mjs`（`askOptions`）第 44 行的 `ask.recorded.option` 永远为空。
- **Boundary**：未记录任何拍板决策的案件（`p.ask.recorded === null`）不得显示 `✓ 已记录`；`recommended` 标记与折叠/展开（`ASK_LIMIT = 3`）行为必须保持不变。
- **Falsifier**：传入包含 `p.ask.recorded = { option: 'finalize', owner: 'user', note: 'approved' }` 且匹配 `options[0].protocol_option === 'finalize'` 的真实投影对象渲染 `briefDocument` 与 `decisionDocument`：修复前两者均不渲染 `✓ 已记录`；修复后两者都在对应选项上渲染 `✓ 已记录` 标签。

## 复现

1. 请求真实 dev GUI 的 `GET /bizsim/projection?run=<workspace>/runs/case-rich`，确认 `p.ask.recorded` 非空而 `p.brief.ask.recorded === undefined`。
2. 构造匹配 `options[0].protocol_option` 的 `p.ask.recorded` 对象分别调用 `briefDocument` 与 `decisionDocument`（ReactDOMServer 渲染）：两者输出 HTML 均不含 `✓ 已记录` / `✓ Recorded`。

## 本该红的检查

- **入口 / 断言缺口**：`tests/contracts/cockpit-documents.spec.mjs` 仅单测了纯函数 `askOptions({ ..., recorded })` 或把 `recorded` 手工塞进 `brief.ask`，未用真实 `buildProjection()` 产出的 `{ brief: { ask }, ask: { recorded } }` 结构做端到端渲染断言。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Decision view and brief surface present evidence, countercase, and HITL cues；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-559`, `BUG-560`, `BUG-564`, `BUG-569`, `BUG-572`
- 说明: 同属 Brief / Decision Studio 数据保真度与决策状态呈现修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-studio.spec.mjs :: BUG-565: briefDocument and decisionDocument merge p.ask.recorded so AskOptions renders view.recorded badge

## 红绿证据

- 先红: AssertionError: briefDocument and decisionDocument omitted view.recorded badge when p.ask.recorded was set
- 后绿: tests/contracts/cockpit-studio.spec.mjs :: BUG-565 PASS
- 变异: `pnpm backlog:prove-red BUG-565-recorded-decision-badge-never-renders-in-brief-or-studio`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/brief.mjs a/packages/bizsim-pack/src/client/surfaces/brief.mjs
index f1d1db12..1b20a6fa 100644
--- b/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -3,7 +3,7 @@
 import { React } from '../react.mjs';
 import { POLL_MS } from '../constants.mjs';
 import { DshButton, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
-import { RunSetState, askWithRecorded, projectionState, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
+import { RunSetState, projectionState, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
 import { AskOptions, EvidenceFooter, FinalLink, Meter, NotReadyTechDetails, Paragraph, Section, Skeleton, StateBox, SurfaceHeader, Tag, missingCategoryKey } from '../primitives.mjs';
 import { CockpitShell } from '../shell.mjs';
 import { cwdKey, useProjection } from '../store.mjs';
@@ -219,7 +219,7 @@ function objectRows(value) {
       var b = p.brief || {};
       var call = b.call || {};
       var crux = b.crux || [];
-      var ask = askWithRecorded(b, p);
+      var ask = b.ask || {};
       var against = b.against || {};
       var gaps = b.gaps || [];
       var degraded = p.errors && p.errors.length > 0;
diff --git b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
index 277fb0bb..1fd7add9 100644
--- b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshHoverCardGroup, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
-import { RunSetState, askWithRecorded, localeOf, projectionState, relativeTime, toneForRecommendation } from '../helpers.mjs';
+import { RunSetState, localeOf, projectionState, relativeTime, toneForRecommendation } from '../helpers.mjs';
 import { AskOptions, EvidenceFooter, FinalLink, Meter, Paragraph, Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
 import { cwdKey, retainDecisionView, useProjection } from '../store.mjs';
 import { useStudio } from '../studio-store.mjs';
@@ -134,7 +134,7 @@ export function decisionDocument(props) {
   var cwd = props.cwd;
   var b = p.brief || {};
   var call = b.call || {};
-  var ask = askWithRecorded(b, p);
+  var ask = b.ask || {};
   var recommendation = call.recommendation ? tr(t, 'recommendation.' + call.recommendation, call.recommendation) : null;
   var confidence = call.confidence ? tr(t, 'confidence.' + call.confidence, call.confidence) : null;
   var runPath = p.run ? p.run.path : null;
@@ -162,8 +162,6 @@ export function decisionDocument(props) {
 
   return React.createElement(DshHoverCardGroup, { className: 'bsim-studio' },
     p.errors && p.errors.length ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.degraded')) : null,
-    props.studioError ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'studio.loadError')) : null,
-    Array.isArray(studio.errors) && studio.errors.length ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'studio.partialError') + studio.errors.join('; ')) : null,
     React.createElement('div', { className: 'bsim-studio-topbar' },
       React.createElement('div', { className: 'bsim-studio-titlewrap' },
         React.createElement('strong', null, tr(t, 'view.decision') + ' · ' + text(p.run && p.run.id, '')),
@@ -310,7 +308,7 @@ export function DecisionView(props) {
     body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, readonly: isBlankViewer, inputActions: isBlankViewer ? null : props.inputActions, openView: props.openView });
   } else {
     body = decisionDocument({
-      t: t, p: p, studio: studioView.data, studioError: studioView.error, cwd: cwd, sessionId: props.sessionId,
+      t: t, p: p, studio: studioView.data, cwd: cwd, sessionId: props.sessionId,
       locale: localeOf(props), openDocument: props.openDocument, openResource: props.openResource,
       inputActions: props.inputActions, openView: props.openView,
     });
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/src/cockpit/projection.mjs`
- `packages/bizsim-pack/src/client/helpers.mjs`

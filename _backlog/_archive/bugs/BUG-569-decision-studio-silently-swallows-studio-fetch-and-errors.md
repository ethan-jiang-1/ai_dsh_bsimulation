---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-569-decision-studio-silently-swallows-studio-fetch-and-errors RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-569: Decision Studio 静默吞掉 detail=studio 请求失败与 studio.errors，专家矩阵/What-If 消失且无任何报错提示

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If"）与 `openspec/specs/cockpit/projection/spec.md` 规定当可视化投影加载失败或部分数据降级时，界面必须向用户如实提示降级/异常，不得静默伪装为空数据。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs:164, 279-308` 并用真实 `case-rich` 投影 + `detail=studio` HTTP 500 故障注入验证）：
  - `DecisionView` 发起 `useStudio(key)` 请求 `/bizsim/projection?...&detail=studio`，但**完全忽略了 `studioView.error` 与 `studioView.loading`**，只将 `studioView.data` 透传给 `decisionDocument`。
  - `decisionDocument` 第 164 行仅检查基础投影的 `p.errors && p.errors.length`，**完全忽略 `studio.errors`**（如 `basis/basis.json`、`scenarios/model.json`、`panel/verdicts/*.json` 读取失败）。
  - 结果：当 `detail=studio` 接口返回 HTTP 500/400 或内部文件损坏时，Decision Studio **没有任何错误或降级横幅**；独立专家评审团矩阵、What-If 交互试算器、情景矩阵与 `BasisRefChip` 悬浮溯源卡全部静默消失，Hero 区域的「决策偏好（Criteria）」直接显示 **`无`（`none`）**，误导决策者以为该案件根本没有专家评审、情景矩阵或决策标准。

## 根因

- **Trigger**：`DecisionView` 挂载时 `/bizsim/projection?...&detail=studio` 请求返回非 2xx / 网络错误，或响应体 `studio.errors` 非空。
- **Mechanism**：`surfaces/decision-studio.mjs`（`DecisionView`）未把 `studioView.error` / `studioView.loading` 传入 `decisionDocument`，且 `decisionDocument` 未汇总 `studio.errors` 触发降级提示横幅，导致整个 Studio 层的故障与错误数组被静默吞噬。
- **Boundary**：`detail=studio` 正常返回且 `studio.errors` 为空时不得显示错误横幅；当案件确实不包含 `model.derived` 时 `WhatIfLab` 仍须安静隐藏（`docs/architecture/cockpit.md`）。
- **Falsifier**：基础 `/bizsim/projection` 返回 200（`case-rich`）而 `detail=studio` 返回 HTTP 500（或返回 `errors: ["panel/verdicts/cfo.json: ..."]`）时渲染 `DecisionView`：修复前 `bsim-state--error` 不存在且 Criteria 显示 `无`；修复后页面显式展示 Studio 加载失败/降级提示。

## 复现

1. 用真实 `case-rich` 的基础投影响应（200 OK），配合 `fetch` 拦截让 `/bizsim/projection?...&detail=studio` 返回 `HTTP 500`。
2. 渲染 `DecisionView`（React 客户端挂载或浏览器打开非空会话的 `决策` 标签页）。
3. 观察 DOM：无 `.bsim-state--error` 提示，专家矩阵与 What-If 消失，`决策偏好（Criteria）` 显示 `无`。

## 本该红的检查

- **断言 / 故障注入缺口**：`tests/contracts/cockpit-studio*.spec.mjs` 未对 `detail=studio` HTTP 500 失败或 `studio.errors` 非空场景断言降级/错误横幅。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Decision Studio renders evidence visuals, provenance hover, and read-only What-If）与 `openspec/specs/cockpit/projection/spec.md`（Studio projection serves bounded read-only visuals with readable labels；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-559`, `BUG-560`, `BUG-564`, `BUG-565`, `BUG-572`
- 说明: 同属 Decision Studio 错误透明性与降级态展示修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-studio.spec.mjs :: BUG-569: DecisionView surfaces studioView.error and studio.errors warnings visibly instead of swallowing failures

## 红绿证据

- 先红: AssertionError: DecisionView must visibly warn when detail=studio fails 500
- 后绿: tests/contracts/cockpit-studio.spec.mjs :: BUG-569 PASS
- 变异: `pnpm backlog:prove-red BUG-569-decision-studio-silently-swallows-studio-fetch-and-errors`

```diff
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

- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/src/client/studio-store.mjs`
- `packages/bizsim-pack/src/cockpit/studio.mjs`

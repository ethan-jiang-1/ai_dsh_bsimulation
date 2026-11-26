---
status: 已修
opened: 2026-11-27
severity: P1
fix: decision-view-dock-isolation
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop) -> GREEN
---

# BUG-287: 全屏决策视图底部被 CaseProgressDock 半透明遮挡文字

## 症状

在中栏会话标签页切换到全屏「决策」（`Decision` / `conversation.view`）视图后，底部输入区上方常驻的 `CaseProgressDock`（`conversation.input.dock`）会以半透明浮层姿态叠压在「决策」长页面的底部内容之上。在「决策」视图的 `还不知道的`（`What is still unknown`）分段处，正文文字（如 `DACH willingness to pay (critical) — analyst / interviews / 2026-11-15`）直接从 `case-rich · 有条件进入` 进度条圆点与标签背后透出并被遮挡，在浅色与深色主题下均造成明显的视觉重影和阅读干扰。

## 根因

- **Trigger → Mechanism → Symptom**: `registration.mjs` 将 `CaseProgressDock` 注入到始终悬浮在中栏下方的 `conversation.input.dock` 槽位，使其即使在用户切换到 `conversation.view`（「决策」全屏视图）时依然保持展示并悬浮在主滚动视口底端；同时 `shell.mjs` 中 `.bsim-dock` 的背景设为 `var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform))`（半透明表面令牌），且下层 `.bsim-view` 滚动区没有与 dock 隔离或为其预留底部非重叠安全距离，导致两者发生 Z 轴叠加与背景透字。
- **Adjacent boundaries**: 在常规「对话」（chat）标签页下，`CaseProgressDock` 仍需停靠在输入区上方以指示实时推演进度并支持折叠；「决策」视图本身需要清晰无遮挡地阅读敏感性表、正反方论证、未决问题与操作入口。
- **Falsifiable observation**: 当用户在「决策」视图中切换与滚动到页面中部/底部，不再看到任何正文文字从 `CaseProgressDock` 后方透出或被裁切，即可验证修复成立。

## 复现

1. 打开已绑定 `case-rich` 案件的活跃会话，折叠右侧栏（或通过顶栏溢出标签点击）进入中栏「决策」标签页。
2. 观察浅色与深色主题下 `还不知道的` 行与下方 `CaseProgressDock` 交界处（实机截图证据：`runtime/e2e/audit/wave3c/01-decision-full-dark.png`、`runtime/e2e/audit/wave3c/01b-decision-full-light.png`）。

## 本该红的检查

- 此前测试均只在「对话」标签页或右侧边栏测试 `.bsim-dock` 与 `.bsim-view`，未在真实 DSH 宿主上将两者同框切换到「决策」视图截图核查重叠与透明度。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 这是 `conversation.view` 激活期与 `conversation.input.dock` 槽位层级/背景令牌问题，不同于 `BUG-289` 的粘性 `.bsim-footer` 与窄宽度响应问题。

## 修好判据

- 切换到「决策」全屏视图时，要么隐去多余的 `CaseProgressDock`（因为当前视口本身已是完整决策面板），要么使用不透明实底容器且确保上层滚动区绝不与其发生文字透出或遮挡；深色与浅色模式均清晰可读。
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop`

## 红绿证据

- 先红: `node --test --test-name-pattern "DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop" tests/contracts/cockpit-client.spec.mjs` 失败（`.bsim-dock` 仍用 `--dsw-elevation-panel`、`CaseProgressDock` 未隐藏）
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/client-modules.spec.mjs`（67/67 pass）
- 变异: `pnpm backlog:prove-red BUG-287-decision-view-overlapped-by-progress-dock` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index bab6bebc..b6347826 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -1009,30 +1009,16 @@ function isCurrent(seq, generation, token) {
     var passiveBySession = {};
     var passiveListeners = {};
     var autoOpenedSessions = {};
-    var decisionViewCount = 0;
-    var decisionViewListeners = [];
     var resetHooks = [];
     var subscribeHooks = [];
 
-    function retainDecisionView() {
-      decisionViewCount += 1;
-      if (decisionViewCount === 1) decisionViewListeners.slice().forEach(function (fn) { fn(true); });
-      return function () {
-        if (decisionViewCount > 0) decisionViewCount -= 1;
-        if (decisionViewCount === 0) decisionViewListeners.slice().forEach(function (fn) { fn(false); });
-      };
+    function hasAutoOpenedSession(sessionId) {
+      return Boolean(sessionId && autoOpenedSessions[sessionId]);
     }
-    function useDecisionViewActive() {
-      var s = React.useState(decisionViewCount > 0);
-      React.useEffect(function () {
-        decisionViewListeners.push(s[1]);
-        s[1](decisionViewCount > 0);
-        return function () { decisionViewListeners = decisionViewListeners.filter(function (fn) { return fn !== s[1]; }); };
-      }, []);
-      return s[0];
+
+    function markAutoOpenedSession(sessionId) {
+      if (sessionId) autoOpenedSessions[sessionId] = true;
     }
-    function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
-    function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
 
     function notifyPassive(sessionId) {
       var list = sessionId ? passiveListeners[sessionId] : null;
@@ -1385,8 +1371,6 @@ function isCurrent(seq, generation, token) {
       passiveBySession = {};
       passiveListeners = {};
       autoOpenedSessions = {};
-      decisionViewCount = 0;
-      decisionViewListeners = [];
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
@@ -2143,7 +2127,7 @@ var SHELL = {
       '.bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
       '.bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }',
       '.bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
-      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px 16px 36px; font-size: 13px; line-height: 1.45; }',
+      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px; font-size: 13px; line-height: 1.45; }',
       '.bsim-table-wrap { overflow-x: auto; }',
       '.bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }',
       '.bsim-table th { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }',
@@ -2199,8 +2183,7 @@ var SHELL = {
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
       '.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }',
-      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
-      ':where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }',
+      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); font-size: 12px; }',
       '.bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
       '.bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }',
       '.bsim-dock-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
@@ -2592,7 +2575,6 @@ function objectRows(value) {
       var cwd = props.cwd;
       var key = cwdKey(props, cwd);
       var view = useProjection(key);
-      React.useEffect(function () { return retainDecisionView(); }, []);
       var p = view.data;
       var body = null;
       var runPath = p && p.run ? p.run.path : null;
@@ -3937,11 +3919,10 @@ function CaseProgressDock(props) {
   var cwd = useSessionCwd(props);
   var view = useProjection(cwdKey(props, cwd));
   useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
-  var decisionActive = useDecisionViewActive();
   var collapsedState = React.useState(false);
   var collapsed = collapsedState[0];
   var setCollapsed = collapsedState[1];
-  if (decisionActive || !isBizSimView(view, props)) return null;
+  if (!isBizSimView(view, props)) return null;
   var p = view.data;
   var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
   var steps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index dc4208f0..c1715c05 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -133,7 +133,7 @@ export var SHELL = {
       '.bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
       '.bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }',
       '.bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
-      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px 16px 36px; font-size: 13px; line-height: 1.45; }',
+      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px; font-size: 13px; line-height: 1.45; }',
       '.bsim-table-wrap { overflow-x: auto; }',
       '.bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }',
       '.bsim-table th { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }',
@@ -189,8 +189,7 @@ export var SHELL = {
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
       '.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }',
-      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
-      ':where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }',
+      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); font-size: 12px; }',
       '.bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
       '.bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }',
       '.bsim-dock-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index faeb297e..0775462f 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -10,30 +10,16 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     var passiveBySession = {};
     var passiveListeners = {};
     var autoOpenedSessions = {};
-    var decisionViewCount = 0;
-    var decisionViewListeners = [];
     var resetHooks = [];
     var subscribeHooks = [];
 
-    export function retainDecisionView() {
-      decisionViewCount += 1;
-      if (decisionViewCount === 1) decisionViewListeners.slice().forEach(function (fn) { fn(true); });
-      return function () {
-        if (decisionViewCount > 0) decisionViewCount -= 1;
-        if (decisionViewCount === 0) decisionViewListeners.slice().forEach(function (fn) { fn(false); });
-      };
+    export function hasAutoOpenedSession(sessionId) {
+      return Boolean(sessionId && autoOpenedSessions[sessionId]);
     }
-    export function useDecisionViewActive() {
-      var s = React.useState(decisionViewCount > 0);
-      React.useEffect(function () {
-        decisionViewListeners.push(s[1]);
-        s[1](decisionViewCount > 0);
-        return function () { decisionViewListeners = decisionViewListeners.filter(function (fn) { return fn !== s[1]; }); };
-      }, []);
-      return s[0];
+
+    export function markAutoOpenedSession(sessionId) {
+      if (sessionId) autoOpenedSessions[sessionId] = true;
     }
-    export function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
-    export function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
 
     function notifyPassive(sessionId) {
       var list = sessionId ? passiveListeners[sessionId] : null;
@@ -386,8 +372,6 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       passiveBySession = {};
       passiveListeners = {};
       autoOpenedSessions = {};
-      decisionViewCount = 0;
-      decisionViewListeners = [];
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 5fc04ebb..9cf8fcab 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -4,7 +4,7 @@ import { React } from '../react.mjs';
 import { DshButton, DshMenuSurface, DshStateDot, DshTag } from '../dsh-primitives.mjs';
 import { KIND } from '../constants.mjs';
 import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
-import { cwdKey, hasAutoOpenedSession, markAutoOpenedSession, onStoreReset, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
+import { cwdKey, hasAutoOpenedSession, markAutoOpenedSession, onStoreReset, usePassiveProjection, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 
 var latestTurnBySession = {};
@@ -161,11 +161,10 @@ export function CaseProgressDock(props) {
   var cwd = useSessionCwd(props);
   var view = useProjection(cwdKey(props, cwd));
   useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
-  var decisionActive = useDecisionViewActive();
   var collapsedState = React.useState(false);
   var collapsed = collapsedState[0];
   var setCollapsed = collapsedState[1];
-  if (decisionActive || !isBizSimView(view, props)) return null;
+  if (!isBizSimView(view, props)) return null;
   var p = view.data;
   var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
   var steps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
diff --git b/packages/bizsim-pack/src/client/surfaces/brief.mjs a/packages/bizsim-pack/src/client/surfaces/brief.mjs
index e293642a..f3577e4a 100644
--- b/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -5,7 +5,7 @@ import { DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../d
 import { RunSetState, localeOf, projectionState, relativeTime, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
 import { AskOptions, EvidenceFooter, FinalLink, Meter, Paragraph, Row, Section, Skeleton, StateBox, SurfaceHeader, Tag } from '../primitives.mjs';
 import { CockpitShell } from '../shell.mjs';
-import { cwdKey, retainDecisionView, useProjection } from '../store.mjs';
+import { cwdKey, useProjection } from '../store.mjs';
 import { reliabilityText, reversibilityLabel, text, tr, trParams } from '../style.mjs';
 
 
@@ -240,7 +240,6 @@ function objectRows(value) {
       var cwd = props.cwd;
       var key = cwdKey(props, cwd);
       var view = useProjection(key);
-      React.useEffect(function () { return retainDecisionView(); }, []);
       var p = view.data;
       var body = null;
       var runPath = p && p.run ? p.run.path : null;
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`CaseProgressDock`、`useDecisionViewActive`）
- `packages/bizsim-pack/src/client/shell.mjs`（`.bsim-dock`、`:has(.bsim-view)`、`.bsim-view`）
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`DecisionView`、`retainDecisionView`）
- `packages/bizsim-pack/src/client/store.mjs`（`retainDecisionView`、`useDecisionViewActive`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-client.spec.mjs`、`checks/test/suite-census.json`

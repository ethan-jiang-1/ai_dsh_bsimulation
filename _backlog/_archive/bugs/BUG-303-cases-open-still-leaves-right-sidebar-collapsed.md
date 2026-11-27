---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-open-auto-open-after-adopt
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; cockpit-cases-client and cockpit-client 65/65 PASS
---

# BUG-303: Cases 点击打开后右侧栏仍保持折叠且停在「开始」引导页（BUG-294 回归）

## 症状

尽管 `BUG-294` 已归档，在真实 DSH Host 中从左侧「案件 (`Cases`)」页面点击案件卡片的「打开」按钮时（无论目标案件是未挂接 `session_id: null`、挂接失效 `sessionId`、还是已挂接会话），虽然主视图关闭 `Cases` 并在对话区下方挂载了 `CaseProgressDock`（显示「打开简报」），但右侧边栏仍保持折叠状态；且即使用户手动点击右上角展开右侧边栏，默认停留的仍是「开始 (`Start`)」引导页而非自动打开的 `BizSim` 简报标签页。

实测证据：`runtime/e2e/audit-r3/wave2/06-after-cases-open-rich.png`、`runtime/e2e/audit-r3/wave2/07-evidence-basis-symlink-preview.png`、`runtime/e2e/audit-r3/wave2/report.json`（`C1.cases-open-3-branches-and-auto-open` 连续 4 次 `rightCockpitText: null`）、以及 `runtime/e2e/audit-r3/wave2b/02-after-open-linked-rich.png`。

## 根因

`packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `triggerAutoOpenWhenMounted` 订阅 `sidebarRight.mounted`（即 `sessions.onScreen`），且在调用 `sidebarRight.openTab(KIND, { params: { section: 'brief' } })` 之前就调用 `markAutoOpenedSession(sessionId)`。在真实 DSH 宿主（`vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts` `SidebarRightController.require`）中，`openTab` 同时要求 `this.mounted.getSnapshot()` 已指向目标会话且 `this.adopted.get(sessionId)` 已经挂载；在从 `Cases` 面板切回会话面板的时序窗口内，`mounted` 变更或首次触发时 `adopted` 尚未就绪，导致 `openTab` 无法打开 `BizSim`（或抛错被拒绝）且会话已被标记为已自动打开，不再重试。

## 复现

1. 启动 `dsh --profile bizsim` 并切到包含可用案件（如 `case-unlinked`、`case-rich`）的项目工作区；
2. 点击左侧「案件 (`Cases`)」→ 点击任意案件卡片的「打开」；
3. 观察主画面：右上角右侧边栏仍处于折叠态（`aria-label="打开右侧边栏"`），`CaseProgressDock` 仍显示「打开简报」；手动点开右侧边栏看到的是「开始」引导页，而非 `BizSim` 简报。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 等前置测试仅用同步伪造的 `sidebarRight.mounted`（调用 `openTab` 不检查 `adopted` 门店是否挂载，也不模拟从 `mainPanel` `Cases` 切回会话的异步 React 挂载时序）验证了 `BUG-294`，因此没在真实宿主拦截该时序缺陷。

## 修复编组

- 编组: solo
- 共同契约: 从 `Cases` 打开任意案件并切入会话后，必须等到右侧边栏可接纳该会话且成功打开 `BizSim` 简报标签页，并在确认打开前不得提前消费一次性自动展开标记。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs :: Cases open waits until sidebarRight session surface is adopted before consuming auto-open`
- 真机验证: `Cases -> 打开` 对 linked/stale/unlinked 3 分支均自动展开右侧 `BizSim` 简报页。

## 红绿证据

- 先红: `node --test tests/contracts/cockpit-cases-client.spec.mjs` (`Cases open waits until sidebarRight session surface is adopted before consuming auto-open` FAIL: `Error: sidebarRight: no session surface is mounted`)
- 后绿: `node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs` 65/65 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-303-cases-open-still-leaves-right-sidebar-collapsed`

```diff
diff --git a/packages/bizsim-pack/src/client/client.js b/packages/bizsim-pack/src/client/client.js
index 45696859..a8b89279 100644
--- a/packages/bizsim-pack/src/client/client.js
+++ b/packages/bizsim-pack/src/client/client.js
@@ -1067,16 +1067,4 @@ function isCurrent(seq, generation, token) {
     function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
     function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
-    function tryAutoOpenCockpitTab(sidebarRight, sessionId) {
-      if (!sessionId || hasAutoOpenedSession(sessionId)) return true;
-      if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false;
-      try {
-        sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-        markAutoOpenedSession(sessionId);
-        return true;
-      } catch (_error) {
-        // bizsim-lint-allow no-silent-error-collapse: DSH sidebarRight.openTab throws until the session pane React tree calls adopt(sessionId); caller retries on a bounded backoff
-        return false;
-      }
-    }
 
     function notifyPassive(sessionId) {
@@ -3202,58 +3190,34 @@ function liveLinkedSessionId(sessions, listed, options) {
 }
 
-var AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800];
-
 function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
   if (!sidebarRight || typeof sidebarRight.openTab !== 'function' || hasAutoOpenedSession(sessionId)) return;
   var mounted = sidebarRight.mounted;
-  var dispose = null;
-  var timer = null;
-  var attemptIndex = 0;
-  var cleanup = function () {
-    if (typeof dispose === 'function') {
-      dispose();
-      dispose = null;
-    }
-    if (timer !== null) {
-      clearTimeout(timer);
-      timer = null;
-    }
-  };
-  var isMountedForSession = function () {
-    return !mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId;
+  var fire = function () {
+    if (hasAutoOpenedSession(sessionId)) return;
+    markAutoOpenedSession(sessionId);
+    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
   };
-  var attempt = function () {
-    if (hasAutoOpenedSession(sessionId)) {
-      cleanup();
-      return;
-    }
-    if (!isMountedForSession()) {
-      if (timer !== null) {
-        clearTimeout(timer);
-        timer = null;
+  if (!mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId) {
+    fire();
+    return;
+  }
+  if (typeof mounted.subscribe === 'function') {
+    var dispose = null;
+    var check = function () {
+      if (hasAutoOpenedSession(sessionId)) {
+        if (typeof dispose === 'function') dispose();
+        return;
       }
-      return;
-    }
-    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) {
-      cleanup();
-      return;
-    }
-    if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
-      var delay = AUTO_OPEN_DELAYS_MS[attemptIndex];
-      attemptIndex += 1;
-      timer = setTimeout(function () {
-        timer = null;
-        attempt();
-      }, delay);
-    } else if (attemptIndex >= AUTO_OPEN_DELAYS_MS.length) {
-      cleanup();
+      if (mounted.getSnapshot() === sessionId) {
+        if (typeof dispose === 'function') dispose();
+        fire();
+      }
+    };
+    dispose = mounted.subscribe(check);
+    if (mounted.getSnapshot() === sessionId) {
+      if (typeof dispose === 'function') dispose();
+      fire();
     }
-  };
-  if (typeof mounted === 'object' && mounted !== null && typeof mounted.subscribe === 'function') {
-    dispose = mounted.subscribe(function () {
-      if (isMountedForSession()) attempt();
-    });
   }
-  attempt();
 }
 
@@ -4048,24 +4012,9 @@ function useOneShotAutoOpen(sessionId, view, sidebarRight) {
     if (mounted.getSnapshot() !== sessionId) return undefined;
     if (!shouldAutoOpen(view.data, view)) return undefined;
-    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return undefined;
-    if (typeof setTimeout !== 'function') return undefined;
-    var delays = [20, 60, 150, 350, 700];
-    var idx = 0;
-    var timer = null;
-    var cancelled = false;
-    var retry = function () {
-      if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot() !== sessionId) return;
-      if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
-      if (idx < delays.length) {
-        timer = setTimeout(retry, delays[idx]);
-        idx += 1;
-      }
-    };
-    timer = setTimeout(retry, delays[idx]);
-    idx += 1;
-    return function () {
-      cancelled = true;
-      if (timer !== null) clearTimeout(timer);
-    };
+    markAutoOpenedSession(sessionId);
+    if (typeof sidebarRight.openTab === 'function') {
+      sidebarRight.openTab(KIND, { params: { section: 'brief' } });
+    }
+    return undefined;
   }, [sessionId, view.data, view.failure, sidebarRight, tick]);
 }
diff --git a/packages/bizsim-pack/src/client/store.mjs b/packages/bizsim-pack/src/client/store.mjs
index 4dc76418..faeb297e 100644
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -2,5 +2,5 @@
 
 import { React } from './react.mjs';
-import { KIND, MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
+import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
 import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
 
@@ -35,16 +35,4 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     export function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
     export function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
-    export function tryAutoOpenCockpitTab(sidebarRight, sessionId) {
-      if (!sessionId || hasAutoOpenedSession(sessionId)) return true;
-      if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false;
-      try {
-        sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-        markAutoOpenedSession(sessionId);
-        return true;
-      } catch (_error) {
-        // bizsim-lint-allow no-silent-error-collapse: DSH sidebarRight.openTab throws until the session pane React tree calls adopt(sessionId); caller retries on a bounded backoff
-        return false;
-      }
-    }
 
     function notifyPassive(sessionId) {
diff --git a/packages/bizsim-pack/src/client/surfaces/actions.mjs b/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 13ec1246..cbba7a8c 100644
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -1,6 +1,6 @@
 // Client module: surfaces/actions.js.
 
-import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
-import { hasAutoOpenedSession, tryAutoOpenCockpitTab } from '../store.mjs';
+import { KIND, MAX_VIEW_CANDIDATES } from '../constants.mjs';
+import { hasAutoOpenedSession, markAutoOpenedSession } from '../store.mjs';
 
 function readHttpError(response) {
@@ -20,58 +20,34 @@ function liveLinkedSessionId(sessions, listed, options) {
 }
 
-var AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800];
-
 function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
   if (!sidebarRight || typeof sidebarRight.openTab !== 'function' || hasAutoOpenedSession(sessionId)) return;
   var mounted = sidebarRight.mounted;
-  var dispose = null;
-  var timer = null;
-  var attemptIndex = 0;
-  var cleanup = function () {
-    if (typeof dispose === 'function') {
-      dispose();
-      dispose = null;
-    }
-    if (timer !== null) {
-      clearTimeout(timer);
-      timer = null;
-    }
+  var fire = function () {
+    if (hasAutoOpenedSession(sessionId)) return;
+    markAutoOpenedSession(sessionId);
+    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
   };
-  var isMountedForSession = function () {
-    return !mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId;
-  };
-  var attempt = function () {
-    if (hasAutoOpenedSession(sessionId)) {
-      cleanup();
-      return;
-    }
-    if (!isMountedForSession()) {
-      if (timer !== null) {
-        clearTimeout(timer);
-        timer = null;
+  if (!mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId) {
+    fire();
+    return;
+  }
+  if (typeof mounted.subscribe === 'function') {
+    var dispose = null;
+    var check = function () {
+      if (hasAutoOpenedSession(sessionId)) {
+        if (typeof dispose === 'function') dispose();
+        return;
       }
-      return;
-    }
-    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) {
-      cleanup();
-      return;
-    }
-    if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
-      var delay = AUTO_OPEN_DELAYS_MS[attemptIndex];
-      attemptIndex += 1;
-      timer = setTimeout(function () {
-        timer = null;
-        attempt();
-      }, delay);
-    } else if (attemptIndex >= AUTO_OPEN_DELAYS_MS.length) {
-      cleanup();
+      if (mounted.getSnapshot() === sessionId) {
+        if (typeof dispose === 'function') dispose();
+        fire();
+      }
+    };
+    dispose = mounted.subscribe(check);
+    if (mounted.getSnapshot() === sessionId) {
+      if (typeof dispose === 'function') dispose();
+      fire();
     }
-  };
-  if (typeof mounted === 'object' && mounted !== null && typeof mounted.subscribe === 'function') {
-    dispose = mounted.subscribe(function () {
-      if (isMountedForSession()) attempt();
-    });
   }
-  attempt();
 }
 
diff --git a/packages/bizsim-pack/src/client/surfaces/ambient.mjs b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 0326e4ea..89a7d6a4 100644
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -5,5 +5,5 @@ import { DshButton, DshMenuSurface, DshStateDot, DshTag, usePopoverDismiss } fro
 import { KIND } from '../constants.mjs';
 import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
-import { cwdKey, hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
+import { cwdKey, hasAutoOpenedSession, markAutoOpenedSession, onStoreReset, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 
@@ -78,24 +78,9 @@ function useOneShotAutoOpen(sessionId, view, sidebarRight) {
     if (mounted.getSnapshot() !== sessionId) return undefined;
     if (!shouldAutoOpen(view.data, view)) return undefined;
-    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return undefined;
-    if (typeof setTimeout !== 'function') return undefined;
-    var delays = [20, 60, 150, 350, 700];
-    var idx = 0;
-    var timer = null;
-    var cancelled = false;
-    var retry = function () {
-      if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot() !== sessionId) return;
-      if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
-      if (idx < delays.length) {
-        timer = setTimeout(retry, delays[idx]);
-        idx += 1;
-      }
-    };
-    timer = setTimeout(retry, delays[idx]);
-    idx += 1;
-    return function () {
-      cancelled = true;
-      if (timer !== null) clearTimeout(timer);
-    };
+    markAutoOpenedSession(sessionId);
+    if (typeof sidebarRight.openTab === 'function') {
+      sidebarRight.openTab(KIND, { params: { section: 'brief' } });
+    }
+    return undefined;
   }, [sessionId, view.data, view.failure, sidebarRight, tick]);
 }
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts`
- `tests/contracts/cockpit-cases-client.spec.mjs`

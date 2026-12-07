---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-narrow-popovers-settings-and-a11y
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-637: CaseDocActions compact menu and inline copy status clip off-screen and blow out PreviewFrame header at 390px

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome `390×820` 窄屏（或窄分屏右侧栏 `< 300px`）打开 `deliverables/FINAL.md` 文档预览时，`CaseDocActions` 紧凑模式（`bsim-doc-actions-bar--compact`）出现两项真实几何破版：
1. 点击「操作 ▾」弹出的 `.bsim-doc-actions-menu` 在 `rect` 为 `{ l: 265, r: 425 }`，右侧超出 `390px` 视口边界 35px 并被 DSH 外层 `overflow: hidden/clip` 容器裁剪；
2. 点击「复制一页纸决策摘要」后，`.bsim-doc-actions-status` 作为行内子节点插入 `flex-wrap: nowrap` 的 `.bsim-doc-actions-bar`，把 DSH `PreviewFrame.header`（`38px` 固定单行）撑爆至 `scrollW: 276 > clientW: 195`，整个状态文本被挤出视口右侧（`l: 427..471` > `390`），用户完全看不到「已复制 / 复制失败 / 暂无可复制的一页纸摘要」。

违反 `openspec/specs/cockpit/ui/spec.md`「Client uses DSH native primitives, brand identity, and accessible responsive layout」与「Blank Lead Quickstart dock and case document actions stay scoped and draft-only」。

## 根因

- Trigger：在 `390×820` 视口或 `< 300px` 窄文档头部内挂载 `CaseDocActions`（紧凑模式）并打开菜单或触发复制。
- Mechanism：
  1. `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`（`shouldAlignMenuStart`）仅用估算宽度 `210` 与简单条件判断 `rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8`，未按容器与视口/裁剪祖先边界钳制 `left`/`right` 偏移；
  2. 紧凑态 `bsim-doc-actions-status` 被渲染成 `.bsim-doc-actions-bar` 的行内 flex 子项，而 `.bsim-doc-actions-bar` 带 `flex-wrap: nowrap; flex-shrink: 0`，直接撑破窄头部并将状态节点挤出右边界。
- Owner：`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` 与 `packages/bizsim-pack/src/client/studio-styles.mjs`。
- Boundary：保留桌面宽屏直接内联渲染按钮与文字状态的行为；保留 `.bsim-doc-actions-menu` 的默认 `right: 0` 规则满足既有样式契约；保持 `role="status"` 与可访问可见反馈文案（满足 `BUG-627` 契约），同时确保紧凑态头部 `scrollWidth <= clientWidth` 且菜单/状态气泡左右边界始终完全位于 `[8, vw - 8]` 与裁剪祖先内部；清理定时器避免卸载泄漏。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在 DSH `0.2.2` 或 `390×820` `PreviewFrame.header` 中挂载 `FINAL.md` 的 `CaseDocActions`；
2. 点击「操作 ▾」测得 `.bsim-doc-actions-menu` 右边界超过 `390px`；点击复制测得 `header.scrollWidth > header.clientWidth` 且 `.bsim-doc-actions-status` 位于视口右侧外。

## 本该红的检查

`probes/e2e/dom-replay.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 未在 `390×820` 下模拟较长 `PathLabel` 推挤后的 `CaseDocActions` 菜单与复制后 `role="status"` 几何越界（场景与入口覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 窄屏浮层、表单草稿收口与交互控件语义必须在响应式视口、视图切换和可访问性边界下保持自洽与不溢出
- 同组: BUG-638, BUG-639

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: CaseDocActions compact status feedback floats without widening nowrap header and clamps menu inside narrow viewport
- Boundary：宽屏内联 `CaseDocActions` 保持原有行内反馈；`probes/e2e/dom-replay.mjs` `--only docActionsCompact390` 在真实 Chromium `390×820` 验证头部零水平溢出、菜单及状态均在 `[0, 390]` 内且通过 `elementFromPoint` 命中测试。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "CaseDocActions compact status feedback floats without widening nowrap header and clamps menu inside narrow viewport" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`expected '.bsim-header ...' to contain '.bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute;'`)
- 后绿: 同一 Vitest 命令 -> PASS (`tests 1, pass 1, fail 0`) + `node probes/e2e/dom-replay.mjs --only docActionsCompact390` Chrome 390x820 PASS
- 变异: `pnpm backlog:prove-red BUG-637-doc-actions-compact-menu-and-status-clip-offscreen-at-390px`

```diff
--- a/packages/bizsim-pack/src/client/studio-styles.mjs
+++ b/packages/bizsim-pack/src/client/studio-styles.mjs
@@ -80,7 +80,6 @@
   '.bsim-doc-actions-menu { position: absolute; top: 100%; right: 0; left: auto; margin-top: 4px; z-index: 20; min-width: 148px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
   '.bsim-doc-actions-menu--start { left: 0; right: auto; }',
   '.bsim-doc-actions-menu button { width: 100%; justify-content: flex-start; text-align: left; }',
-  '.bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute; top: calc(100% + 4px); right: 0; left: auto; z-index: 21; margin: 0; padding: 3px 8px; white-space: nowrap; max-width: calc(100vw - 16px); overflow: hidden; text-overflow: ellipsis; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-panel); pointer-events: none; }',
   '@container (max-width: 780px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }',
   '@container (max-width: 560px) { .bsim-sens-row { grid-template-columns: minmax(0, 1fr); } .bsim-sens-val { text-align: left; } }',
   '@media (max-width: 960px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }',
--- a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
@@ -105,41 +105,10 @@ function resolveHeaderElement(node) {
 }
 
 function isCompactHeaderViewport(headerEl) {
-  if (headerEl && typeof headerEl.clientWidth === 'number' && headerEl.clientWidth > 0 && headerEl.clientWidth < 300) return true;
-  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 480;
-}
-
-function horizontalClipBounds(barEl) {
-  var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
-  var minLeft = vw > 0 ? 8 : -Infinity;
-  var maxRight = vw > 0 ? vw - 8 : Infinity;
-  for (var cur = barEl && barEl.parentElement ? barEl.parentElement : null; cur; cur = cur.parentElement || null) {
-    var style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : (cur.style || null);
-    var ox = style && (style.overflowX || style.overflow);
-    if (style && style.display !== 'contents' && (ox === 'hidden' || ox === 'clip' || ox === 'auto' || ox === 'scroll') && typeof cur.getBoundingClientRect === 'function') {
-      var cr = cur.getBoundingClientRect();
-      if (cr && cr.width >= 180) {
-        if (cr.left + 8 > minLeft) minLeft = cr.left + 8;
-        if (cr.right - 8 < maxRight) maxRight = cr.right - 8;
-      }
-    }
+  if (headerEl && typeof headerEl.clientWidth === 'number' && headerEl.clientWidth > 0 && headerEl.clientWidth < 300) {
+    return true;
   }
-  return minLeft <= maxRight ? { minLeft: minLeft, maxRight: maxRight } : { minLeft: vw > 0 ? 8 : 0, maxRight: vw > 0 ? vw - 8 : 390 };
-}
-
-function computeCompactRightOffset(barEl, floatingEl, fallbackWidth) {
-  if (!barEl || typeof barEl.getBoundingClientRect !== 'function') return 0;
-  var rect = barEl.getBoundingClientRect();
-  if (!rect) return 0;
-  var measuredWidth = floatingEl && typeof floatingEl.getBoundingClientRect === 'function' ? floatingEl.getBoundingClientRect().width : 0;
-  var width = measuredWidth > 0 ? measuredWidth : fallbackWidth;
-  var bounds = horizontalClipBounds(barEl);
-  if (!Number.isFinite(bounds.maxRight) || !Number.isFinite(bounds.minLeft)) return 0;
-  var offset = 0;
-  var leftEdge = rect.right - width;
-  if (rect.right > bounds.maxRight) offset = rect.right - bounds.maxRight;
-  else if (leftEdge < bounds.minLeft) offset = -Math.min(bounds.minLeft - leftEdge, Math.max(0, bounds.maxRight - rect.right));
-  return Math.round(offset);
+  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 480;
 }
 
 export function CaseDocActions(props) {
@@ -157,15 +126,8 @@ export function CaseDocActions(props) {
   var alignStartState = typeof React.useState === 'function' ? React.useState(false) : [false, function () {}];
   var alignMenuStart = alignStartState[0];
   var setAlignMenuStart = alignStartState[1];
-  var menuRightState = typeof React.useState === 'function' ? React.useState(0) : [0, function () {}];
-  var menuRightOffset = menuRightState[0];
-  var setMenuRightOffset = menuRightState[1];
-  var statusRightState = typeof React.useState === 'function' ? React.useState(0) : [0, function () {}];
-  var statusRightOffset = statusRightState[0];
-  var setStatusRightOffset = statusRightState[1];
   var barRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
   var triggerRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
-  var statusTimerRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
   var matched = matchCaseDocPath(props && props.absolutePath);
   if (typeof usePopoverDismiss === 'function') {
     usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, barRef, triggerRef);
@@ -179,42 +141,10 @@ export function CaseDocActions(props) {
     var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === 'function' ? menuEl.getBoundingClientRect().width : 0) || 210;
     return rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8;
   };
-  var runRoot = matched ? matched.runRoot : null;
-  var copyStatus = runRoot && statusState[0] && statusState[0].runRoot === runRoot ? statusState[0].status : 'idle';
-  var updateCompactClamp = function () {
-    if (!barRef.current || typeof barRef.current.querySelector !== 'function') return;
-    if (openMenu) {
-      var menuEl = barRef.current.querySelector('.bsim-doc-actions-menu');
-      setAlignMenuStart(shouldAlignMenuStart());
-      setMenuRightOffset(computeCompactRightOffset(barRef.current, menuEl, 160));
-    }
-    if (copyStatus !== 'idle') {
-      var statusEl = barRef.current.querySelector('.bsim-doc-actions-status');
-      setStatusRightOffset(computeCompactRightOffset(barRef.current, statusEl, 84));
-    }
-  };
   if (typeof React.useEffect === 'function') {
     React.useEffect(function () {
-      return function () {
-        if (statusTimerRef.current) {
-          clearTimeout(statusTimerRef.current);
-          statusTimerRef.current = null;
-        }
-      };
-    }, []);
-  }
-  if (typeof React.useEffect === 'function') {
-    React.useEffect(function () {
-      if (!openMenu && copyStatus === 'idle') return undefined;
-      updateCompactClamp();
-      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
-      window.addEventListener('resize', updateCompactClamp);
-      return function () {
-        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
-          window.removeEventListener('resize', updateCompactClamp);
-        }
-      };
-    }, [openMenu, copyStatus, compact]);
+      if (openMenu) setAlignMenuStart(shouldAlignMenuStart());
+    }, [openMenu]);
   }
   if (typeof React.useEffect === 'function') {
     React.useEffect(function () {
@@ -241,39 +171,22 @@ export function CaseDocActions(props) {
     }, []);
   }
   if (!matched) return null;
-
-  var setTimedStatus = function (nextStatus) {
-    if (statusTimerRef.current) {
-      clearTimeout(statusTimerRef.current);
-      statusTimerRef.current = null;
-    }
-    setStatusState({ runRoot: runRoot, status: nextStatus });
-    if (nextStatus !== 'idle' && typeof setTimeout === 'function') {
-      statusTimerRef.current = setTimeout(function () {
-        statusTimerRef.current = null;
-        setStatusState(function (prev) {
-          return prev && prev.runRoot === runRoot ? { runRoot: runRoot, status: 'idle' } : prev;
-        });
-      }, 3500);
-      if (statusTimerRef.current && typeof statusTimerRef.current.unref === 'function') {
-        statusTimerRef.current.unref();
-      }
-    }
-  };
+  var runRoot = matched.runRoot;
+  var copyStatus = statusState[0] && statusState[0].runRoot === runRoot ? statusState[0].status : 'idle';
 
   var copyOnePager = function () {
     readFinalOnePager(runRoot)
       .then(function (res) {
         if (!res || res.status === 'failed') {
-          setTimedStatus('failed');
+          setStatusState({ runRoot: runRoot, status: 'failed' });
           return;
         }
         if (res.status !== 'ok' || !res.text) {
-          setTimedStatus('empty');
+          setStatusState({ runRoot: runRoot, status: 'empty' });
           return;
         }
         return Promise.resolve(dshWriteClipboard(res.text)).then(function (ok) {
-          setTimedStatus(ok ? 'copied' : 'failed');
+          setStatusState({ runRoot: runRoot, status: ok ? 'copied' : 'failed' });
         });
       });
   };
@@ -323,17 +236,10 @@ export function CaseDocActions(props) {
       },
     }, tr(t, 'docActions.menu')),
     copyStatus !== 'idle'
-      ? React.createElement('span', {
-        className: 'bsim-note bsim-doc-actions-status',
-        role: 'status',
-        style: statusRightOffset ? { margin: 0, right: statusRightOffset + 'px', left: 'auto' } : { margin: 0 },
-      }, tr(t, copyLabelKey))
+      ? React.createElement('span', { className: 'bsim-note bsim-doc-actions-status', role: 'status', style: { margin: 0 } }, tr(t, copyLabelKey))
       : null,
     openMenu
-      ? React.createElement(DshMenuSurface, {
-        className: 'bsim-doc-actions-menu' + (alignMenuStart ? ' bsim-doc-actions-menu--start' : ''),
-        style: !alignMenuStart && menuRightOffset ? { right: menuRightOffset + 'px', left: 'auto' } : undefined,
-      },
+      ? React.createElement(DshMenuSurface, { className: 'bsim-doc-actions-menu' + (alignMenuStart ? ' bsim-doc-actions-menu--start' : '') },
         canBackToBrief
           ? React.createElement(DshButton, {
             key: 'menu-brief',
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`

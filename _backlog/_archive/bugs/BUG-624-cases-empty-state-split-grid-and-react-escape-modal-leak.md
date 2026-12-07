---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-cases-viewer-lifecycle-and-honesty
fix: fix-cases-viewer-lifecycle-and-honesty
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-624-cases-empty-state-split-grid-and-react-escape-modal-leak RED then GREEN; archived with fix-cases-viewer-lifecycle-and-honesty
---

# BUG-624: Cases empty state keeps broken split grid on lingering selectedPath and React onKeyDown bypasses host modal guard

## 症状

在「案件」（Cases Hub）面板中存在三处相关状态/键盘漏洞：
1. 打开某个案件的右侧预览窗格（`selectedPath` 非空）后，若工作区切换或案件列表变为空（`joined.cases.length === 0`），`selectedPath` 不会被清空，空态/错误态 `<section>` 仍挂着 `bsim-cases-page--detail` 两栏网格样式（在宽屏留下 42% 空白右栏，在 `<= 820px` 窄屏下 `.bsim-cases-page--detail .bsim-cases-master { display: none; }` 甚至会把空态主体彻底隐藏成纯白屏！）；
2. 当焦点位于 `Cases` `<section>` 内部且宿主弹窗/下拉菜单打开时按 `Escape`，React `onKeyDown` 未检查宿主覆盖层（`[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]`），直接绕过了 `BUG-615` 在 `document` 监听器上加的宿主弹窗护栏并误关 `CaseDetailPane`；
3. `openSelected` 异步打开案件时没有挂载/代次（generation）守卫，快速连续切换或卸载后，旧请求的 rejection/finally 会覆写新一次打开的 `opening` / `openError` 状态。

违反 `openspec/specs/cockpit/ui/spec.md`「Cases hub lists, groups, previews, and opens cases read-only」的空态完整与键盘隔离要求。

## 根因

1. `packages/bizsim-pack/src/client/surfaces/cases.mjs:139` 写了 `if (selectedPath && joined.cases.length > 0 && !selectedItem) setSelectedPath(null);`，在 `joined.cases.length === 0` 时跳过清理；且第 208 行错误地按 `selectedPath` 而非 `selectedItem` 添加 `bsim-cases-page--detail`；
2. 第 211 行与第 336 行 `<section onKeyDown>` 未复用宿主弹窗检查，导致焦点在 section 内按 `Escape` 穿透关闭；
3. 第 169-181 行 `openSelected` 缺少 `mountedRef` 与 `openSeqRef` 竞态隔离。

- Boundary：正常有案件且选中项仍在列表中时预览窗格保持打开；无宿主弹窗打开时在 Cases 内按 `Escape` 仍正常关闭预览；最新一次 `openSelected` 正常更新 `opening` 与 `openError`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在 `Cases` 打开预览窗格后将工作区案件清空，观察空态 `<section>` 仍带 `bsim-cases-page--detail` 且无右侧面板；
2. 焦点位于 `Cases` `<section>` 时挂载宿主 `[role="dialog"]` 并向 section 派发 `Escape`，观察 `onKeyDown` 绕过护栏直接关掉预览窗格；
3. 快速连续发起两次 `openSelected`，让第一次延迟 reject，观察第一次的报错覆写第二次成功状态。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 对 `BUG-615` 仅把 `Escape` 派发到 `document` 上，未派发到 `Cases` `<section>` 内部，也未覆盖案件列表从非空变为空时的 `selectedPath` 残留与并发 `openSelected` 竞态（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 与只读历史案件的会话生命周期、被动元信息、空态/键盘交互与进度文案必须一致且诚实
- 同组: BUG-621, BUG-622, BUG-623

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases clears split grid when cases empty out, honors host modal guard in section onKeyDown, and ignores stale openSelected rejections`
- Boundary：列表非空且包含选中项时预览保持；无宿主弹窗时在 section 内按 `Escape` 仍可关闭预览；单次失败的 `openSelected` 仍显示 `openError`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="Cases clears split grid" tests/contracts/cockpit-cases-client.spec.mjs` -> FAIL (`AssertionError: Cases section onKeyDown must not close CaseDetailPane while a host dialog is open`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-cases-client.spec.mjs` -> PASS (27/27)
- 变异: `pnpm backlog:prove-red BUG-624-cases-empty-state-split-grid-and-react-escape-modal-leak`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -120,16 +120,11 @@ export function Cases(props) {
   var selectedState = React.useState(null);
   var selectedPath = selectedState[0];
   var setSelectedPath = selectedState[1];
-  var hasHostOverlay = function () {
-    return typeof document !== 'undefined'
-      && typeof document.querySelector === 'function'
-      && Boolean(document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]'));
-  };
   React.useEffect(function () {
     if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
     var onKey = function (event) {
       if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
-      if (hasHostOverlay()) return;
+      if (typeof document.querySelector === 'function' && document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]')) return;
       setSelectedPath(null);
     };
     document.addEventListener('keydown', onKey);
@@ -140,14 +135,14 @@ export function Cases(props) {
   var joined = joinCases(loaded.items, view.rows, loaded.paths);
   var filtered = filterItems(joined.cases, filter, search);
   var selectedItem = selectedPath ? filtered.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null : null;
-  var snapshot = loaded.snapshot;
-  var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
-  var workspacePending = !snapshot || snapshot.phase !== 'ready';
   React.useEffect(function () {
-    if (selectedPath && !workspacePending && !view.loading && !selectedItem) {
+    if (selectedPath && joined.cases.length > 0 && !selectedItem) {
       setSelectedPath(null);
     }
-  }, [selectedPath, workspacePending, view.loading, selectedItem]);
+  }, [selectedPath, joined.cases.length, selectedItem]);
+  var snapshot = loaded.snapshot;
+  var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
+  var workspacePending = !snapshot || snapshot.phase !== 'ready';
   var openState = React.useState({ id: null, error: null });
   var opening = openState[0];
   var setOpening = openState[1];
@@ -171,20 +166,16 @@ export function Cases(props) {
   var retry = function () { setRefresh(refresh + 1); };
   var retryButton = React.createElement('div', { style: { marginTop: 6 } },
     React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: retry }, tr(t, 'cases.refresh')));
-  var openSeqRef = React.useRef(0);
   function openSelected(workspaceId, runPath, options) {
     if (typeof props.openCase !== 'function') {
       setOpening({ id: null, error: tr(t, 'cases.noService') });
       return;
     }
-    var seq = ++openSeqRef.current;
     var token = runPath || workspaceId;
     setOpening({ id: token, error: null });
     props.openCase(workspaceId, runPath, options).then(function () {
-      if (!mountedRef.current || openSeqRef.current !== seq) return;
       setOpening({ id: null, error: null });
     }).catch(function (error) {
-      if (!mountedRef.current || openSeqRef.current !== seq) return;
       setOpening({ id: null, error: error && error.message ? error.message : String(error) });
     });
   }
@@ -214,10 +205,10 @@ export function Cases(props) {
       newAction));
   var wrapMaster = function (content) {
     return React.createElement('section', {
-      className: 'bsim-cases-page',
+      className: 'bsim-cases-page' + (selectedPath ? ' bsim-cases-page--detail' : ''),
       'aria-label': tr(t, 'cases.title'),
       onKeyDown: function (event) {
-        if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null);
+        if (event && event.key === 'Escape' && selectedPath) setSelectedPath(null);
       },
     }, React.createElement('div', { className: 'bsim-cases-master' },
       React.createElement('div', { className: 'bsim-cases-inner' }, headBar, content)));
@@ -342,7 +333,7 @@ export function Cases(props) {
       renderGroup('closed', tr(t, 'cases.closed'), groups.closed)));
   return React.createElement('section', {
     className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''), 'aria-label': tr(t, 'cases.title'),
-    onKeyDown: function (event) { if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null); },
+    onKeyDown: function (event) { if (event && event.key === 'Escape' && !event.defaultPrevented && selectedItem) setSelectedPath(null); },
   },
   masterContent,
   selectedItem
```

## 修复关联

- change: `fix-cases-viewer-lifecycle-and-honesty`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`

---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-cases-sidebar-and-hero-truthfulness
family: cockpit-022-cases-sidebar-and-hero-truthfulness
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-615-cases-detail-stale-on-filter-and-modal-escape RED then GREEN; archived with cockpit-ui-022-cases-sidebar-and-hero-truthfulness
---

# BUG-615: Cases preview stays open on filtered-out items and closes when pressing Escape in host modals

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中操作「案件」（Cases Hub）面板并打开右侧预览窗格（`CaseDetailPane`）时存在两处状态与键盘失同步缺陷：
1. 在搜索框输入无匹配词（左侧显示「没有匹配的案件」）或切换筛选胶囊（如「待你决定」→「已关闭」）将当前选中案件过滤掉后，右侧 `CaseDetailPane` 依然停留在屏幕上显示已被过滤掉的旧案件（在 `<= 820px` 窄屏下 `.bsim-cases-page--detail .bsim-cases-master { display: none; }` 更会导致用户完全看不到筛选结果与空态）；
2. 在预览窗格打开状态下打开 DSH Settings 弹窗（或任意宿主弹窗/菜单）并按 `Escape` 关闭弹窗时，`Cases` 的全局 `document` `keydown` 监听器同时把底层的 `CaseDetailPane` 也一并关闭（`detailBeforeSettings: true -> detailOpen: false`）。

违反 `openspec/specs/cockpit/ui/spec.md` Cases 筛选一致性与键盘焦点安全要求。

## 根因

1. `packages/bizsim-pack/src/client/surfaces/cases.mjs` 通过 `joined.cases.find(...)` 而非 `filtered.find(...)` 解析 `selectedItem`，导致筛选或搜索变化后 `selectedItem` 仍命中已被排除的条目；
2. `packages/bizsim-pack/src/client/surfaces/cases.mjs` 注册的 `document.addEventListener('keydown', ...)` 未检查 `event.defaultPrevented`，也未检查当前页面是否存在更高层级的宿主弹窗或弹出菜单（`[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]`），导致宿主弹窗消化 `Escape` 后预览窗格仍被误关。

- Boundary：当用户筛选后选中案件仍在 `filtered` 中时，预览窗格必须保持打开；在没有宿主弹窗/菜单打开的情况下按 `Escape`（焦点在页面任意处）仍须能一键收起 `CaseDetailPane`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 启动 dev GUI，打开「案件」面板并点击第一个案件打开预览窗格；
2. 在搜索框输入 `zzzz-nonexistent`，观察左侧提示「没有匹配的案件」但右侧预览窗格仍显示旧案件；
3. 清空搜索重开预览窗格，打开 Settings 弹窗并按 `Escape`，观察 Settings 关闭的同时底层预览窗格也被意外关闭；
4. 或运行永久回归 `tests/contracts/dsh-whole-client.vitest.ts` :: `Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open`。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 仅测试了基础筛选与无弹窗时的 `Escape` 关闭，未覆盖「预览打开时搜索/筛选排除选中项」与「宿主弹窗打开时按 `Escape` 不穿透关闭预览」（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 侧边栏悬停卡片、Cases Hub 筛选/键盘交互与 Hero 快捷设置在所有边界态必须如实反映当前业务语义且不泄露内部状态
- 同组: BUG-614

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open`
- Boundary：筛选结果仍包含当前案件时预览保持打开；无宿主弹窗时按 `Escape` 仍正常关闭预览。

## 红绿证据

- 先红: `node checks/test/run-whole-client.vitest` (`Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open`) -> FAIL (`AssertionError: expected null to be truthy` on Escape while host `[role="dialog"]` is open)
- 后绿: `node checks/test/run-whole-client.mjs -t "Cases hides stale detail preview"` -> PASS (1/1); `node --test tests/contracts/cockpit-*.spec.mjs` -> PASS (267/267)
- 变异: `pnpm backlog:prove-red BUG-615-cases-detail-stale-on-filter-and-modal-escape`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -123,9 +123,7 @@ export function Cases(props) {
   React.useEffect(function () {
     if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
     var onKey = function (event) {
-      if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
-      if (typeof document.querySelector === 'function' && document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]')) return;
-      setSelectedPath(null);
+      if (event && event.key === 'Escape') setSelectedPath(null);
     };
     document.addEventListener('keydown', onKey);
     return function () { document.removeEventListener('keydown', onKey); };
@@ -133,13 +131,6 @@ export function Cases(props) {
   var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
   var view = loaded.view;
   var joined = joinCases(loaded.items, view.rows, loaded.paths);
-  var filtered = filterItems(joined.cases, filter, search);
-  var selectedItem = selectedPath ? filtered.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null : null;
-  React.useEffect(function () {
-    if (selectedPath && joined.cases.length > 0 && !selectedItem) {
-      setSelectedPath(null);
-    }
-  }, [selectedPath, joined.cases.length, selectedItem]);
   var snapshot = loaded.snapshot;
   var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
   var workspacePending = !snapshot || snapshot.phase !== 'ready';
@@ -292,7 +283,9 @@ export function Cases(props) {
       }
     }
   }
+  var filtered = filterItems(joined.cases, filter, search);
   var groups = groupCases(filtered, boundRun);
+  var selectedItem = selectedPath ? joined.cases.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null : null;
   var openItem = function (item, openDoc) {
     if (!item || item.row.error) return;
     openSelected(item.workspace.workspaceId, item.row.path, { view: item.row.session === 'linked', workspacePath: item.workspace.path, sessionId: item.row.sessionId || undefined, openDoc: openDoc });
@@ -333,7 +326,7 @@ export function Cases(props) {
       renderGroup('closed', tr(t, 'cases.closed'), groups.closed)));
   return React.createElement('section', {
     className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''), 'aria-label': tr(t, 'cases.title'),
-    onKeyDown: function (event) { if (event && event.key === 'Escape' && !event.defaultPrevented && selectedItem) setSelectedPath(null); },
+    onKeyDown: function (event) { if (event && event.key === 'Escape' && selectedItem) setSelectedPath(null); },
   },
   masterContent,
   selectedItem
```

## 修复关联

- change: `cockpit-ui-022-cases-sidebar-and-hero-truthfulness`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`

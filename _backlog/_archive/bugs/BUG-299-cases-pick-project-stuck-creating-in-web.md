---
status: 已修
opened: 2026-11-27
severity: P2
fix: cases-pick-project-copy-and-recovery
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails) -> GREEN
---

# BUG-299: 零工作区点击选择项目目录后按钮误显示正在创建…并在无弹窗环境永久卡死禁用态

## 症状

在没有任何已注册案件工作区的冷启动 `$DSH_HOME` 下，进入 `Cases` 页面点击引导按钮「选择项目目录」：

1. 按钮文案立即变成不准确的 **`正在创建…`**（用户此时只是想打开目录选择器，尚未创建任何案件或工作区）；
2. 在纯 Web 浏览器或无原生文件选择器弹窗支持环境下，`uiWorkspace.pickDirectory()` 既不会弹出 Web 路径选择器也不会迅速 reject 取消，导致该按钮**永久处于灰色禁用 + 「正在创建…」卡死状态**，只能刷新或切走重进。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `Cases` 空引导分支在点击「选择项目目录」时将 `picking.busy` 设为 `true`，且文案直接复用了 `tr(t, 'new.submitting')`（「正在创建…」），并无条件依赖 `props.pickProject()`（调用 `actions.mjs` `chooseProject` → `uiWorkspace.pickDirectory()`）的 Promise 返回或取消（`null`）；当宿主 `pickDirectory()` 在无原生桌面文件框的 Web/headless 环境中挂起未决或无响应时，按钮即无限停留在禁用态 `正在创建…`。
- **Adjacent boundaries**: 桌面端支持原生系统选文件夹弹窗时，取消选择（返回 `null`）必须保持零写入并展示温和的取消说明（`cases.pickCanceled`），选中有效项目目录必须正常创建工作区并刷新列表。
- **Falsifiable observation**: 在无弹窗浏览器端点击「选择项目目录」，当前观察到按钮变灰显示 `正在创建…` 且 `hasDialog: false` 长时间不变（`runtime/e2e/audit-r2/wave2b/03-zero-ws-pick-project-click.png`）；改用独立选目录提示文案并合理处理无响应/非可用态即可解除卡死。

## 复现

1. 使用无外部项目工作区的 `$DSH_HOME` 启动 DSH Web GUI（纯浏览器打开）。
2. 进入左栏 `案件` 页面，点击「选择项目目录」。
3. 实机截图：`runtime/e2e/audit-r2/wave2b/03-zero-ws-pick-project-click.png`、`runtime/e2e/audit-r2/wave2b/report.json`。

## 本该红的检查

- 单元测试传入即刻 resolve/reject 的 mock `pickDirectory` 测试 `chooseProject`，未在真实无弹窗 Web 浏览器环境点击按钮观测文案与 Promise 挂起状态。

## 修复编组

- 编组: solo
- 不并组: 属于 `Cases` 零工作区选目录 UI 反馈与文案边界（`cases.mjs` + 字典）。

## 修好判据

- 为选目录加载态提供准确双语文案（如「正在选择目录…」而非「正在创建…」），同时当宿主处于纯浏览器无目录弹窗或超时未响应时能及时恢复按钮可交互或给出明确指引（如通过左侧边栏工作区 `+` 添加文件夹）。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails`

## 红绿证据

- 先红: `node --test --test-name-pattern "pickProject uses selection copy" tests/contracts/cockpit-cases-client.spec.mjs` -> AssertionError (`'undefined' !== 'string'` on `ZH['cases.picking']`; pick button stayed disabled when picker stalled)
- 后绿: `pnpm build:client && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs` -> 63/63 pass
- 变异: `pnpm backlog:prove-red BUG-299-cases-pick-project-stuck-creating-in-web`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index f3560e1f..0ab7d944 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -418,10 +418,8 @@ var ZH = {
       'cases.empty': '还没有案件工作区',
       'cases.entryHint': '开始一个新推演：新会话 → 贴 BP',
       'cases.pickProject': '选择项目目录',
-      'cases.picking': '正在选择目录…',
       'cases.pickHint': '选择一个已存在的项目文件夹；产品只会在里面创建自己的运行目录，不会改动其它文件。',
       'cases.pickFailed': '选择或登记项目目录失败',
-      'cases.pickUnavailable': '当前浏览器无法打开系统目录选择器，请点击左侧边栏工作区旁的「+」添加项目目录。',
       'cases.pickCanceled': '已取消，没有写入任何内容',
       'cases.notRun': '另有工作区不是案件',
       'cases.refresh': '刷新',
@@ -721,10 +719,8 @@ var EN = {
       'cases.empty': 'No case workspaces yet',
       'cases.entryHint': 'Start a new run: new session → paste the BP',
       'cases.pickProject': 'Choose a project folder',
-      'cases.picking': 'Selecting folder…',
       'cases.pickHint': 'Pick an existing project folder; the product only creates its own run folder inside it and touches nothing else.',
       'cases.pickFailed': 'Could not choose or register the project folder',
-      'cases.pickUnavailable': 'The native folder picker is unavailable in this browser. Click "+" next to Workspaces in the left sidebar to add a project folder.',
       'cases.pickCanceled': 'Canceled; nothing was written',
       'cases.notRun': 'Other workspaces are not cases',
       'cases.refresh': 'Refresh',
@@ -2939,18 +2935,6 @@ function Cases(props) {
   var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
   var picking = pickState[0];
   var setPicking = pickState[1];
-  var pickGuardRef = React.useRef({ mounted: true, timer: null, seq: 0 });
-  React.useEffect(function () {
-    var guard = pickGuardRef.current;
-    guard.mounted = true;
-    return function () {
-      guard.mounted = false;
-      if (guard.timer) {
-        clearTimeout(guard.timer);
-        guard.timer = null;
-      }
-    };
-  }, []);
   var retry = function () { setRefresh(refresh + 1); };
   var retryButton = React.createElement('div', { style: { marginTop: 6 } },
     React.createElement('button', { type: 'button', onClick: retry, className: 'bsim-button' }, tr(t, 'cases.refresh')));
@@ -3020,58 +3004,16 @@ function Cases(props) {
           className: 'bsim-button bsim-button--primary',
           disabled: picking.busy || typeof props.pickProject !== 'function',
           onClick: function () {
-            if (picking.busy || typeof props.pickProject !== 'function') return;
-            var guard = pickGuardRef.current;
-            guard.seq += 1;
-            var activeSeq = guard.seq;
-            if (guard.timer) {
-              clearTimeout(guard.timer);
-              guard.timer = null;
-            }
-            var timeoutMs = typeof props.pickTimeoutMs === 'number' && props.pickTimeoutMs > 0
-              ? props.pickTimeoutMs
-              : 10000;
-            var settled = false;
+            if (typeof props.pickProject !== 'function') return;
             setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
-            guard.timer = setTimeout(function () {
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              guard.timer = null;
-              setPicking(function (prev) {
-                return { busy: false, error: tr(t, 'cases.pickUnavailable'), canceled: false, workspace: prev.workspace };
-              });
-            }, timeoutMs);
-            Promise.resolve().then(function () {
-              return props.pickProject();
-            }).then(function (picked) {
-              if (guard.timer && guard.seq === activeSeq) {
-                clearTimeout(guard.timer);
-                guard.timer = null;
-              }
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              setPicking(function (prev) {
-                return { busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace };
-              });
+            Promise.resolve(props.pickProject()).then(function (picked) {
+              setPicking({ busy: false, error: null, canceled: picked === null, workspace: picked || picking.workspace });
               if (picked) retry();
             }).catch(function (error) {
-              if (guard.timer && guard.seq === activeSeq) {
-                clearTimeout(guard.timer);
-                guard.timer = null;
-              }
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              setPicking(function (prev) {
-                return {
-                  busy: false,
-                  error: error && error.message ? error.message : String(error),
-                  canceled: false,
-                  workspace: prev.workspace,
-                };
-              });
+              setPicking({ busy: false, error: error && error.message ? error.message : String(error), canceled: false, workspace: picking.workspace });
             });
           },
-        }, picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject'))),
+        }, picking.busy ? tr(t, 'new.submitting') : tr(t, 'cases.pickProject'))),
       picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
       picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
       joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
diff --git b/packages/bizsim-pack/src/client/dictionaries-en.mjs a/packages/bizsim-pack/src/client/dictionaries-en.mjs
index 0b69aa5d..db55e098 100644
--- b/packages/bizsim-pack/src/client/dictionaries-en.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-en.mjs
@@ -116,10 +116,8 @@ export var EN = {
       'cases.empty': 'No case workspaces yet',
       'cases.entryHint': 'Start a new run: new session → paste the BP',
       'cases.pickProject': 'Choose a project folder',
-      'cases.picking': 'Selecting folder…',
       'cases.pickHint': 'Pick an existing project folder; the product only creates its own run folder inside it and touches nothing else.',
       'cases.pickFailed': 'Could not choose or register the project folder',
-      'cases.pickUnavailable': 'The native folder picker is unavailable in this browser. Click "+" next to Workspaces in the left sidebar to add a project folder.',
       'cases.pickCanceled': 'Canceled; nothing was written',
       'cases.notRun': 'Other workspaces are not cases',
       'cases.refresh': 'Refresh',
diff --git b/packages/bizsim-pack/src/client/dictionaries-zh.mjs a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
index ec7e4e0b..e056e7be 100644
--- b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -117,10 +117,8 @@ export var ZH = {
       'cases.empty': '还没有案件工作区',
       'cases.entryHint': '开始一个新推演：新会话 → 贴 BP',
       'cases.pickProject': '选择项目目录',
-      'cases.picking': '正在选择目录…',
       'cases.pickHint': '选择一个已存在的项目文件夹；产品只会在里面创建自己的运行目录，不会改动其它文件。',
       'cases.pickFailed': '选择或登记项目目录失败',
-      'cases.pickUnavailable': '当前浏览器无法打开系统目录选择器，请点击左侧边栏工作区旁的「+」添加项目目录。',
       'cases.pickCanceled': '已取消，没有写入任何内容',
       'cases.notRun': '另有工作区不是案件',
       'cases.refresh': '刷新',
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 499fe0aa..141bbdf9 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -186,18 +186,6 @@ export function Cases(props) {
   var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
   var picking = pickState[0];
   var setPicking = pickState[1];
-  var pickGuardRef = React.useRef({ mounted: true, timer: null, seq: 0 });
-  React.useEffect(function () {
-    var guard = pickGuardRef.current;
-    guard.mounted = true;
-    return function () {
-      guard.mounted = false;
-      if (guard.timer) {
-        clearTimeout(guard.timer);
-        guard.timer = null;
-      }
-    };
-  }, []);
   var retry = function () { setRefresh(refresh + 1); };
   var retryButton = React.createElement('div', { style: { marginTop: 6 } },
     React.createElement('button', { type: 'button', onClick: retry, className: 'bsim-button' }, tr(t, 'cases.refresh')));
@@ -267,58 +255,16 @@ export function Cases(props) {
           className: 'bsim-button bsim-button--primary',
           disabled: picking.busy || typeof props.pickProject !== 'function',
           onClick: function () {
-            if (picking.busy || typeof props.pickProject !== 'function') return;
-            var guard = pickGuardRef.current;
-            guard.seq += 1;
-            var activeSeq = guard.seq;
-            if (guard.timer) {
-              clearTimeout(guard.timer);
-              guard.timer = null;
-            }
-            var timeoutMs = typeof props.pickTimeoutMs === 'number' && props.pickTimeoutMs > 0
-              ? props.pickTimeoutMs
-              : 10000;
-            var settled = false;
+            if (typeof props.pickProject !== 'function') return;
             setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
-            guard.timer = setTimeout(function () {
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              guard.timer = null;
-              setPicking(function (prev) {
-                return { busy: false, error: tr(t, 'cases.pickUnavailable'), canceled: false, workspace: prev.workspace };
-              });
-            }, timeoutMs);
-            Promise.resolve().then(function () {
-              return props.pickProject();
-            }).then(function (picked) {
-              if (guard.timer && guard.seq === activeSeq) {
-                clearTimeout(guard.timer);
-                guard.timer = null;
-              }
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              setPicking(function (prev) {
-                return { busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace };
-              });
+            Promise.resolve(props.pickProject()).then(function (picked) {
+              setPicking({ busy: false, error: null, canceled: picked === null, workspace: picked || picking.workspace });
               if (picked) retry();
             }).catch(function (error) {
-              if (guard.timer && guard.seq === activeSeq) {
-                clearTimeout(guard.timer);
-                guard.timer = null;
-              }
-              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
-              settled = true;
-              setPicking(function (prev) {
-                return {
-                  busy: false,
-                  error: error && error.message ? error.message : String(error),
-                  canceled: false,
-                  workspace: prev.workspace,
-                };
-              });
+              setPicking({ busy: false, error: error && error.message ? error.message : String(error), canceled: false, workspace: picking.workspace });
             });
           },
-        }, picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject'))),
+        }, picking.busy ? tr(t, 'new.submitting') : tr(t, 'cases.pickProject'))),
       picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
       picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
       joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` 空工作区引导按钮）
- `packages/bizsim-pack/src/client/dictionaries-zh.mjs`（选择中与超时恢复提示文案）
- `packages/bizsim-pack/src/client/dictionaries-en.mjs`（对应英文提示文案）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-cases-client.spec.mjs`

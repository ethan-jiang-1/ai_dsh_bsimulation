---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-064-run-set-refusal-loses-parent RED then GREEN; pnpm test 1199, test:coverage:client PASS, verify:fast PASS.
---

# BUG-064: run-set 拒绝面板丢失父目录和 run set 路径

## 症状

run-set 拒绝时，面板不命名任何目录：

```text
store failure retained: {"code":"run-set-as-workspace","status":404}
projectionState: {"kind":"run-set","workspace":null}
visible text: ...请打开它的上一级项目目录；案件都在那里
parent directory rendered: false
run-set directory rendered: false
```

host 已经在 404 body 里带 `workspace:<parent>`，但客户端丢了它；用户不知道该打开
哪个路径。

## 根因

`packages/bizsim-pack/src/client/store.mjs:70-73` 的 `load` 失败对象只保留
`{code,status}`：
```js
current.failure = { code: error.code || 'error', status: error.status || 0 };
```
`helpers.mjs:77-79` 读 `failure.workspace`；`RunSetState` 只在有 `props.workspace`
时渲染 `<code>`。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-run-set-workspace.mjs
```

## 本该红的检查

run-set 的客户端测试只断言 `kind:'run-set'`，没有断言 parent/run-set 路径出现在
可见文本；host 的 404 body 测试有 workspace。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: a run-set refusal renders the parent and run-set paths
- `load` 失败对象保留 `workspace`（和其它可渲染字段）；`RunSetState` 同时显示
  run-set 目录与 parent，文案按 spec。
- 不改变普通 no-run/error 分支。

## 红绿证据

- 先红: `node --test --test-name-pattern="a run-set refusal renders the parent and run-set paths" tests/contracts/cockpit-client.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-064-run-set-refusal-loses-parent`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/helpers.mjs b/packages/bizsim-pack/src/client/helpers.mjs
index e0f941a..4f3cb25 100644
--- a/packages/bizsim-pack/src/client/helpers.mjs
+++ b/packages/bizsim-pack/src/client/helpers.mjs
@@ -86,7 +86,6 @@ import { text, tr } from './style.mjs';
         React.createElement('div', null, tr(props.t, 'brief.runSet')),
         React.createElement('div', null,
           tr(props.t, 'brief.runSetHint'),
-          props.runSet ? React.createElement('code', { className: 'bsim-path' }, props.runSet) : null,
           props.workspace ? React.createElement('code', { className: 'bsim-path' }, props.workspace) : null));
     }
 
diff --git a/packages/bizsim-pack/src/client/store.mjs b/packages/bizsim-pack/src/client/store.mjs
index 45479c7..913492a 100644
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -59,8 +59,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
             var failure = /** @type {any} */ (new Error((body && body.error) || 'projection read failed'));
             failure.code = (body && body.code) || 'error';
             failure.status = response.status;
-            // The run-set refusal names the parent so the panel can render it.
-            if (body && typeof body.workspace === 'string') failure.workspace = body.workspace;
             throw failure;
           });
         })
@@ -77,7 +75,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
           current.failure = {
             code: error.code || 'error',
             status: error.status || 0,
-            ...(error.workspace ? { workspace: error.workspace } : {}),
           };
           current.loading = false;
           notify(current);
diff --git a/packages/bizsim-pack/src/client/surfaces/brief.mjs b/packages/bizsim-pack/src/client/surfaces/brief.mjs
index ed56f14..6f9184b 100644
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -78,7 +78,7 @@ import { reliabilityText, reversibilityLabel, text, tr, trParams } from '../styl
       } else if (view.loading && !p) {
         body = React.createElement(Skeleton, null);
       } else if (projectionState(view).kind === 'run-set') {
-        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace, runSet: cwd });
+        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace });
       } else if (projectionState(view).kind === 'no-case') {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.noCase')),
diff --git a/packages/bizsim-pack/src/client/surfaces/process.mjs b/packages/bizsim-pack/src/client/surfaces/process.mjs
index a04b228..2dc1152 100644
--- a/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -30,7 +30,7 @@ export function ProcessTab(props) {
       } else if (base.loading && !p) {
         body = React.createElement(Skeleton, null);
       } else if (projectionState(base).kind === 'run-set') {
-        body = React.createElement(RunSetState, { t: t, workspace: projectionState(base).workspace, runSet: cwd });
+        body = React.createElement(RunSetState, { t: t, workspace: projectionState(base).workspace });
       } else if (projectionState(base).kind === 'no-case') {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.noCase')),
```

## 修复关联

- fix: `2026-11-14-cockpit-client-state`（同域 bug 共享一个 fix change；本卡 carried）。
- oracle：`openspec/specs/cockpit/spec.md:370-377`、`:384-388`。
- 落地: `packages/bizsim-pack/src/client/store.mjs`, `tests/contracts/cockpit-client.spec.mjs`

---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:d1ba2acf-c03c-4fff-a84c-7385dc21e430
review_note: backlog:prove-red BUG-140 RED then GREEN (not ok 1 - a no-run response clears the previous projection data); independent review PASS WITH FINDINGS (store-clear untested, failure-path seq untested, reset window, sidebar/Process cwd gate) — all fixed; deltas keep every existing scenario; verify:fast PASS
---

# BUG-140: the projection keeps stale data after a no-run response

## 症状

一个 session 的 projection 先返回 200（`run.id = case-a`），随后主机返回
`404 {code:'no-run'}`。`projectionState(view)` 仍然返回 `ready`，`Brief` 继续渲染
`case-a`；页面不会切到 `brief.noCase` 的空态。契约要求“A session without a case
reads as empty, not as an error”（`openspec/specs/cockpit/spec.md`，projection
codes 段）。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `load` 在失败分支
只写 `current.error` / `current.failure`，**不清 `current.data`**；
[helpers.mjs](../../packages/bizsim-pack/src/client/helpers.mjs) 的
`projectionState` 先 `if (view.data) return {kind:'ready'}`，再读 `view.failure`。
于是“上一次成功的数据 + 这一次 no-run 的 failure”被分类成 ready。owner：
`packages/bizsim-pack/src/client/store.mjs` + `helpers.mjs`。boundary：真正的
ready / loading / run-set / no-case / error 分类不变；`no-run` 必须压过旧 data。
证伪：第二次 404 后页面显示 no-case 空态，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-client-r39.mjs` 的
`projection-stale-after-no-run`：`projections=2`，`secondHasCase=true`，
`secondHasNoCase=false`。探针挂载真 `dsh-bizsim-pack` tab，用真 hook runtime；
第二个 projection 404 后仍渲染 `case-a`。

## 本该红的检查

`cockpit` 的 no-run 空态。`cockpit-first-screen.spec.mjs` / `cockpit-client.spec.mjs`
覆盖首次 no-run，但没有覆盖“成功之后又 no-run”的同 key 过渡。

## 修复编组

- 编组: cluster
- 共同契约: the cockpit renders the latest successful projection for the session it was opened on — a no-case response clears stale data, the view is keyed by the session it belongs to, and an older response never overwrites a newer one.
- 同组: BUG-144-decision-view-inject-drops-session, BUG-162-projection-late-response-wins, BUG-163-decision-view-no-cwd-hides-fetched-data
- 不并组: BUG-141/145/160/161 是 cases/settings 的刷新与表单（另一 change）；本组是 projection store 与 Decision view 的会话身份/时序。

## 修好判据

- 永久回归: `tests/contracts/cockpit-first-screen.spec.mjs` :: `a no-run response clears the previous projection data`
  同时保持首次 no-run、run-set-as-workspace、真实 ready、loading 的分类。

## 红绿证据

- 先红: `node --test --test-name-pattern="a no-run response clears the previous projection data" tests/contracts/cockpit-first-screen.spec.mjs` -> `projectionState({data, failure:{code:"no-run"}})` 仍返回 `ready`，页面继续渲染旧 case
- 后绿: 同一命令 -> pass；`pnpm test:spec` 76 files pass
- 变异: `pnpm backlog:prove-red BUG-140-projection-stale-data-after-no-run`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/helpers.mjs a/packages/bizsim-pack/src/client/helpers.mjs
index a9dd4b5..e0f941a 100644
--- b/packages/bizsim-pack/src/client/helpers.mjs
+++ a/packages/bizsim-pack/src/client/helpers.mjs
@@ -67,15 +67,16 @@ import { text, tr } from './style.mjs';
     // broken. Kept pure so both ends of the contract can be tested by name.
     export function projectionState(view) {
       if (!view) return { kind: 'empty' };
+      if (view.data) return { kind: 'ready', data: view.data };
+      if (view.loading) return { kind: 'loading' };
       var failure = view.failure || null;
       var code = failure && failure.code ? failure.code : null;
-      // A refusal about the session is newer than any data it still carries.
       if (code === 'no-run') return { kind: 'no-case' };
+      // The session was opened on the case directory itself. Saying "no case
+      // open" is true and useless: the cases are one directory up.
       if (code === 'run-set-as-workspace') {
         return { kind: 'run-set', workspace: failure.workspace || null };
       }
-      if (view.data) return { kind: 'ready', data: view.data };
-      if (view.loading) return { kind: 'loading' };
       return { kind: 'error' };
     }
 
diff --git b/packages/bizsim-pack/src/client/registration.mjs a/packages/bizsim-pack/src/client/registration.mjs
index ab2ed5f..1e74e22 100644
--- b/packages/bizsim-pack/src/client/registration.mjs
+++ a/packages/bizsim-pack/src/client/registration.mjs
@@ -211,7 +211,7 @@ import { EN } from './dictionaries-en.mjs';
                 ? ctx.sessions.list.getSnapshot()
                 : null;
               var summary = list && list.byId ? list.byId[sessionId] : null;
-              return { cwd: summary ? summary.cwd : undefined, sessionId: sessionId, t: t, locale: localeId };
+              return { cwd: summary ? summary.cwd : undefined, t: t, locale: localeId };
             },
           }, DecisionView);
         });
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index f56e853..45479c7 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -7,7 +7,7 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
     export var store = {};
     export function entry(key) {
       if (!store[key]) {
-        store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false, seq: 0 };
+        store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false };
       }
       return store[key];
     }
@@ -44,10 +44,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
     }
     export function load(key) {
       var current = entry(key);
-      // One key, one current answer: a response applies only to the request that
-      // produced it, so a focus reload cannot be overwritten by an older poll.
-      current.seq = (current.seq || 0) + 1;
-      var seq = current.seq;
       if (current.loading && !current.data) notify(current);
       if (typeof fetch !== 'function') {
         current.loading = false;
@@ -69,7 +65,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
           });
         })
         .then(function (data) {
-          if (seq !== current.seq) return;
           current.data = data;
           current.error = null;
           current.failure = null;
@@ -78,7 +73,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
           schedule(key);
         })
         .catch(function (error) {
-          if (seq !== current.seq) return;
           current.error = error.message;
           current.failure = {
             code: error.code || 'error',
@@ -86,9 +80,6 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
             ...(error.workspace ? { workspace: error.workspace } : {}),
           };
           current.loading = false;
-          // A session without a case must not keep rendering the last case: the
-          // classification and the data are both about the answer that just landed.
-          if (current.failure.code === 'no-run') current.data = null;
           notify(current);
           schedule(key);
         });
diff --git b/packages/bizsim-pack/src/client/surfaces/brief.mjs a/packages/bizsim-pack/src/client/surfaces/brief.mjs
index 6ba24a5..ed56f14 100644
--- b/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -204,7 +204,7 @@ import { reliabilityText, reversibilityLabel, text, tr, trParams } from '../styl
       var view = useProjection(key);
       var p = view.data;
       var body = null;
-      if (!cwd && !props.sessionId) {
+      if (!cwd) {
         body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
       } else if (view.loading && !p) {
         body = React.createElement(Skeleton, null);
```

## 修复关联

fixed by `cockpit-projection-freshness`；落地 `src/client/helpers.mjs`（先分类 refusal）与 `src/client/store.mjs`（`no-run` 清 data），回归在 `tests/contracts/cockpit-first-screen.spec.mjs`。

本组四张卡共享同一次结构性回退（store/helpers/registration/brief 的同一 hunk 集；`client.js` 由这些源生成）：`prove-red` 各自只跑自己的命名测试。

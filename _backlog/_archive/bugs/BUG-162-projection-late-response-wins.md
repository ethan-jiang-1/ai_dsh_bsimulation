---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:d1ba2acf-c03c-4fff-a84c-7385dc21e430
review_note: backlog:prove-red BUG-162-projection-late-response-wins RED then GREEN (its own named regression); shared client patch, each card's test is its own
---

# BUG-162: an older projection response overwrites the newer one

## 症状

Brief 的 projection 有一个 GET 在飞行；用户 focus（或 auto-bind 的 reload）发起
第二个 GET。第二个先返回并渲染 `newer`；随后第一个返回，把 `newer` 覆盖成
`older`。用户看到旧 case 数据，最长到下一次 2s poll。一个 no-run 的旧响应也可
把刚 bind 成功的 panel 打回 no-case。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `load` 没有
per-key request sequence；每个 `.then`/`.catch` 无条件写
`current.data/error/failure`，subscribe→load、window focus、`view.reload` 可以
重叠。owner：`packages/bizsim-pack/src/client/store.mjs`。boundary：正常单请求、
late response after unsubscribe 不 rearm poll、轮询 2s 不变；旧请求的响应不能
覆盖新请求。证伪：旧响应最后落地但页面保持 newer，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs` 的 P5：
mount Brief；window focus 发 request 2；先 resolve newer → tree `newer`；再
resolve request 1 → tree `older`，`newer` 消失，gets=2。

## 本该红的检查

cockpit 的 one projection/“one refresh SHALL update both”
（`openspec/specs/cockpit/spec.md`）。现有
[cockpit-client.spec.mjs](../../tests/contracts/cockpit-client.spec.mjs) 的 late
test 只断言 unsubscribe 后不 rearm timer，没有重叠两个已 resolve 的读。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-140（the projection renders the latest fact for its session）
- 同组: BUG-140-projection-stale-data-after-no-run（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `an older projection response cannot overwrite a newer one`
  同时保持单请求、unsubscribe timer、focus/reload、no-run 分类。

## 红绿证据

- 先红: `node --test --test-name-pattern="an older projection response cannot overwrite a newer one" tests/contracts/cockpit-client.spec.mjs` -> 先发的旧响应后到，覆盖新数据
- 后绿: 同一命令 -> pass；`pnpm test:spec` 76 files pass
- 变异: `pnpm backlog:prove-red BUG-162-projection-late-response-wins`（反向补丁见下）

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

fixed by `cockpit-projection-freshness`；落地 `src/client/store.mjs` 的 per-key request sequence，回归在 `tests/contracts/cockpit-client.spec.mjs`。

本组四张卡共享同一次结构性回退（store/helpers/registration/brief 的同一 hunk 集；`client.js` 由这些源生成）：`prove-red` 各自只跑自己的命名测试。

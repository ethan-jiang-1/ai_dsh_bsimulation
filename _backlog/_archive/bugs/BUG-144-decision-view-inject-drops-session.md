---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:d1ba2acf-c03c-4fff-a84c-7385dc21e430
review_note: backlog:prove-red BUG-144-decision-view-inject-drops-session RED then GREEN (its own named regression); shared client patch, each card's test is its own
---

# BUG-144: the conversation view injection drops sessionId and reads the workspace as a run

## 症状

`conversation.view` 的 `inject(sessionId)` 返回 `{cwd, t, locale}`，**没有
`sessionId`**。`DecisionView` 用 `cwdKey(props, cwd)`；`props.sessionId` 是
undefined，key 退化成 workspace 路径，projection 请求变成
`/bizsim/projection?run=<workspace>`。一个 workspace 有 2 个 run 时，这个请求
命中 `runFrom` 的 multiple-runs 分支，返回 `404 not-a-run`；主对话视图看不到
会话已经绑定的 run。单 run workspace 靠“single run”侥幸能工作，所以测试容易绿。

## 根因

[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) 的
`inject: function (sessionId) { ... return { cwd: summary ? summary.cwd : undefined, t: t, locale: localeId }; }`
没有把收到的 `sessionId` 放进 props；
[brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs) 的
`DecisionView` 依赖 `props.sessionId` 走 `session:<id>` key 和 `FinalLink`。
owner：`packages/bizsim-pack/src/client/registration.mjs` +
`surfaces/brief.mjs`。boundary：真正的单 run、run-set、no-case 分支不变；
多 run workspace + 已绑定 session 必须用 `session:<id>`。证伪：inject 返回
sessionId 或 DecisionView 在多 run workspace 下仍显示绑定 run，这个观察就不成立。

## 复现

静态：`view.inject('session-1')` 的返回对象没有 `sessionId` 键
（`tests/contracts/cockpit-client.spec.mjs` 的
`the client registers one Decision view and its session-local injection` 只断言
`cwd`/`t`）。运行时：把 inject 的 props 直接挂到 `DecisionView`，fake fetch 记录
URL；key 是 workspace，URL 是 `?run=<workspace>`，不是 `?session=session-1`。
多 run 的 projection 结果见 R38 的 multiple-runs 404 观察
的 404 形状（已归档）。

## 本该红的检查

cockpit 的 “one conversation.view entry ... session-local injection”
（`openspec/specs/cockpit/spec.md`）与 session-bound projection。现有测试只
断言 inject 有 cwd/t，没有断言 sessionId；多 run 的 Cases 测试也没有挂
conversation.view。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-140（the projection renders the latest fact for its session）
- 同组: BUG-140-projection-stale-data-after-no-run（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the conversation view injection carries the session id`
  同时断言 `DecisionView` 的 projection URL 用 `session:<id>`，并保持单 run、
  run-set、no-case 的现有分支。

## 红绿证据

- 先红: `node --test --test-name-pattern="the conversation view injection carries the session id" tests/contracts/cockpit-client.spec.mjs` -> `inject()` 不返回 sessionId，projection URL 用 workspace 路径
- 后绿: 同一命令 -> pass；`pnpm test:spec` 76 files pass
- 变异: `pnpm backlog:prove-red BUG-144-decision-view-inject-drops-session`（反向补丁见下）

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

fixed by `cockpit-projection-freshness`；落地 `src/client/registration.mjs`（injection 带 `sessionId`），回归在 `tests/contracts/cockpit-client.spec.mjs`。

本组四张卡共享同一次结构性回退（store/helpers/registration/brief 的同一 hunk 集；`client.js` 由这些源生成）：`prove-red` 各自只跑自己的命名测试。

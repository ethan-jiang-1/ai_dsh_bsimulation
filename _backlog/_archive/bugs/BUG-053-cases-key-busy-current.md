---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-053-cases-key-busy-current RED then GREEN; pnpm test 1199, test:coverage:client PASS, verify:fast PASS.
---

# BUG-053: cases 同一 workspace 多卡共用 key 且 busy/current 串

## 症状

同一 workspace 的两个 run 在 Cases 里：

```text
cards rendered: 2
React keys in order: [ 'w1', 'w1' ]
after clicking Open on case-a, busy flags: [ 'case-a=true', 'case-b=true' ]
```

两卡共用 key；点一个两条都显示 “Opening…”/disabled。`current` 标签与
current-first 排序也因 run-path vs workspace-cwd 比较而不触发。

## 根因

`packages/bizsim-pack/src/client/surfaces/cases.mjs`：

- `key: item.workspace.workspaceId`，但 `joinCases` 每个 run 产一项（同一 workspace
  多 run 必然重复 key）；
- `busy: opening.id === item.workspace.workspaceId`，`opening.id` 也是 workspace id；
- `current: normalizePath(item.row.path) === normalizePath(currentCwd)` 与
  `cases.mjs:64` 的排序把 run path 和 workspace cwd 比较。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-cases-keys.mjs
```

## 本该红的检查

Cases 的 hook 测试只有单 run；没有“同 workspace 两 run 的唯一 key / 单卡 busy /
current 命中”的断言。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: two runs in one workspace render distinct keys and one busy card
- 覆盖: tests/contracts/cockpit-client.spec.mjs :: the current run is marked from the session binding
- key/busy 用 run path（或 workspaceId+run path 的稳定组合）；current 用 run path
  与 session 的 bound run/working directory 比较，而不是 workspace cwd。

## 红绿证据

- 先红: `node --test --test-name-pattern="two runs in one workspace render distinct keys and one busy card" tests/contracts/cockpit-client.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-053-cases-key-busy-current`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 4dff064..c2ce0f3 100644
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -280,8 +280,7 @@ export function CaseCard(props) {
           setOpening({ id: null, error: tr(t, 'cases.noService') });
           return;
         }
-        var token = runPath || workspaceId;
-        setOpening({ id: token, error: null });
+        setOpening({ id: workspaceId, error: null });
         props.openCase(workspaceId, runPath, { view: Boolean(view) }).then(function () {
           setOpening({ id: null, error: null });
         }).catch(function (error) {
@@ -347,30 +346,19 @@ export function CaseCard(props) {
       var openError = opening.error
         ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + opening.error)
         : null;
-      // The current run is the session's bound run; a session opened on the
-      // project directory has no run path there, so the rows' sessionId is the
-      // authoritative binding.
-      var boundRun = currentCwd;
-      for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
-        if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
-          boundRun = joined.cases[boundIndex].row.path;
-          break;
-        }
-      }
-      var groups = groupCases(joined.cases, boundRun);
+      var groups = groupCases(joined.cases, currentCwd);
       var renderGroup = function (key, label, items) {
         if (!items.length) return null;
         return React.createElement(Section, { key: key, title: label },
           React.createElement('div', { className: 'bsim-list' }, items.map(function (item) {
             return React.createElement(CaseCard, {
-              key: item.row.path,
+              key: item.workspace.workspaceId,
               t: t,
               locale: props.locale,
               workspace: item.workspace,
               row: item.row,
-              current: (props.sessionId && item.row.sessionId === props.sessionId)
-                || normalizePath(item.row.path) === normalizePath(boundRun),
-              busy: opening.id === item.row.path,
+              current: normalizePath(item.row.path) === normalizePath(currentCwd),
+              busy: opening.id === item.workspace.workspaceId,
               open: function () { openSelected(item.workspace.workspaceId, item.row.path, item.row.session === 'linked'); },
             });
           })));
```

## 修复关联

- fix: `2026-11-14-cockpit-client-state`（同域 bug 共享一个 fix change；本卡 源卡）。
- oracle：`openspec/specs/cockpit/spec.md:205-210`（列出同一 workspace 的两个 run）、
  `docs/design/40-cockpit.md:96-97`（per-case open）；React key 唯一性。
- 落地: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `tests/contracts/cockpit-client.spec.mjs`

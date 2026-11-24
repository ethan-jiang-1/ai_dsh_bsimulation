---
status: 已修
opened: 2026-11-24
severity: P1
fix: cases-current-run-binding
review: agent
reviewed: 2026-11-24
reviewer: subagent:0e462d08-db4f-4fd5-9c29-864c722677e9
review_note: backlog:prove-red BUG-248 RED then GREEN; reviewer 0e462d08 CHANGES-REQUIRED then APPROVE after the route now always answers currentRun:null; 69/69 cockpit tests
---

# BUG-248: cases-viewer-current-run-overwritten

## 症状

在 Cockpit Cases 页面中，当当前会话（`props.sessionId`）此前拥有/创建过 `case-a`（`row.sessionId === props.sessionId`），随后在只读预览模式下切换到 `case-b`（服务端 `/bizsim/cases` 已按有效工作目录返回 `currentRun: '/ws/runs/case-b'`）时，`Cases` 组件没有标记会话实际绑定的 `case-b`，反而继续把旧的 `case-a` 标记为 `current: true` 而把 `case-b` 标为 `current: false`。这直接违反 `openspec/specs/cockpit/spec.md#L994-L1006`（"The cases home SHALL mark as current the run a session is effectively bound to, including the working directory a viewer session sets."），也与 `packages/bizsim-pack/src/client/surfaces/cases.mjs#L159-L161` 自身的注释相矛盾。

实测输出（`view.currentRun = '/ws/runs/case-b'`，`session-1` 仍记在 `case-a.sessionId` 上）：
- `CaseCard` props：`[ { slug: 'case-a', current: true }, { slug: 'case-b', current: false } ]`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: 存在 `view.currentRun`（由宿主 `workingDirectory` 有效绑定解析，例如 viewer 会话指向 `case-b`），同时列表里另有同一 `props.sessionId` 曾拥有的旧 case（`case-a`）。
- **mechanism**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 第 162 行虽先写 `var boundRun = view.currentRun || currentCwd;`，但第 163-168 行的 `for` 循环没有加 `if (!boundRun)` 条件就无条件把 `boundRun` 覆盖成 `row.sessionId === props.sessionId` 的 `case-a`；且第 180-181 行传给 `CaseCard` 的 `current` 表达式写成 `(props.sessionId && item.row.sessionId === props.sessionId) || normalizePath(item.row.path) === normalizePath(boundRun)`——即使不覆盖 `boundRun`，这个 `||` 也会同时高亮 `case-a` 与 `case-b` 两张卡；另外当服务端明确返回 `currentRun: null` 且项目目录本身恰好不是某个 run 时，应以 `boundRun` 的单一解析结果为准，而非用 `props.sessionId` 越过 `view.currentRun` 抢标另一张卡。
- **owner**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 中的 `Cases`。
- **boundary**: 当宿主未返回 `view.currentRun`（例如未绑定或兼容旧场景）时，仍应保留 owner row 作为兜底；当项目无任何绑定 run（`currentRun: null` 且会话不在某 run 目录上）时，不得标记任何卡片为 `current`。
- **falsifier**: 仅在 `!view.currentRun`（且无有效 run binding）时再执行 owner row 兜底循环，并将 `CaseCard` 的 `current` 简化为 `Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun)`；重跑同一组件渲染，结果为 `[ { slug: 'case-a', current: false }, { slug: 'case-b', current: true } ]`。

## 复现

```sh
node --input-type=module - <<'EOF'
import { setReact } from './packages/bizsim-pack/src/client/react.mjs';
import { Cases } from './packages/bizsim-pack/src/client/surfaces/cases.mjs';

const wsItem = { workspaceId: 'ws1', id: 'ws1', path: '/ws', title: 'WS' };
const fakeWorkspaces = { list: { getSnapshot: () => ({ phase: 'ready', items: [wsItem] }), subscribe: () => () => {} } };
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({
    currentRun: '/ws/runs/case-b',
    cases: [{ path: '/ws', isWorkspace: true, runs: [
      { slug: 'case-a', path: '/ws/runs/case-a', sessionId: 'session-1', session: 'linked', updatedAt: '2026-01-01T00:00:00Z', phase: 'intake', ready: { ok: false } },
      { slug: 'case-b', path: '/ws/runs/case-b', sessionId: 'session-other', session: 'linked', updatedAt: '2026-01-02T00:00:00Z', phase: 'intake', ready: { ok: false } },
    ]}],
  }),
});

const states = [];
const effects = [];
let idx = 0;
const render = (fn) => { idx = 0; effects.length = 0; return fn(); };
setReact({
  useState(init) { const i = idx++; if (!(i in states)) states[i] = typeof init === 'function' ? init() : init; return [states[i], (v) => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; },
  useEffect(fn) { effects.push(fn); },
  useMemo(fn) { return fn(); },
  useRef(v) { return { current: v }; },
  createElement(type, props, ...children) { const ch = children.length > 0 ? (children.length === 1 ? children[0] : children) : props?.children; return { type, props: { ...(props || {}), ...(ch !== undefined ? { children: ch } : {}) } }; },
});

const call = () => Cases({ t: (k) => k, sessionId: 'session-1', useSessions: (s) => s({ byId: { 'session-1': { cwd: '/ws' } } }), workspaces: fakeWorkspaces });
render(call); for (const e of [...effects]) e();
await new Promise((r) => setTimeout(r, 20));
const tree = render(call);
const cards = [];
(function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (Array.isArray(n)) return n.forEach(walk);
  if (typeof n.type === 'function') { if (n.type.name === 'CaseCard') cards.push({ slug: n.props.row.slug, current: Boolean(n.props.current) }); return walk(n.type(n.props || {})); }
  if (n.props?.children) walk(n.props.children);
})(tree);
console.log(cards);
EOF
```

实际观察：`[ { slug: 'case-a', current: true }, { slug: 'case-b', current: false } ]`。

## 本该红的检查

- **空间 / 入口面**：`tests/lib/cockpit/cockpit-cases.e2e.mjs` 验证了服务端 `POST /bizsim/cases` 返回正确的 `currentRun`，但客户端组件渲染测试（`tests/lib/cockpit/reachability.spec.mjs` 与 `tests/contracts/cockpit-client.spec.mjs`）没有在 `sessionId` 拥有 `case-a` 且 `view.currentRun === case-b` 时断言 `Cases` / `CaseCard.current` 的客户端逻辑。

## 修复编组

- 编组: solo
- 不并组: BUG-243: different client seam (`SettingsTab` / `ProcessTab` null state)

## 修好判据

- 永久回归: `tests/lib/cockpit/cases-current-run.spec.mjs` :: `Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current`
- boundary: `tests/lib/cockpit/` 与 `tests/contracts/cockpit-client.spec.mjs` 全部测试保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current" tests/lib/cockpit/cases-current-run.spec.mjs` -> fail（`case-a` 被标为 current）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-248-cases-viewer-current-run-overwritten`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index 632a2ce1..3b3db3f0 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -231,20 +231,20 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       var items = snapshot && snapshot.items ? snapshot.items : [];
       var paths = workspacePaths(items);
       var key = paths.join('\n');
-      var state = React.useState({ loading: true, rows: [], error: null, currentRun: undefined });
+      var state = React.useState({ loading: true, rows: [], error: null, currentRun: null });
       var view = state[0];
       var setView = state[1];
       React.useEffect(function () {
         if (paths.length === 0) {
-          setView({ loading: false, rows: [], error: null, currentRun: undefined });
+          setView({ loading: false, rows: [], error: null, currentRun: null });
           return undefined;
         }
         if (typeof fetch !== 'function') {
-          setView({ loading: false, rows: [], error: 'fetch unavailable', currentRun: undefined });
+          setView({ loading: false, rows: [], error: 'fetch unavailable', currentRun: null });
           return undefined;
         }
         var alive = true;
-        setView(function (current) { return { loading: true, rows: current.rows, error: null, currentRun: current.currentRun }; });
+        setView(function (current) { return { loading: true, rows: current.rows, error: null, currentRun: current.currentRun ?? null }; });
         fetch('/bizsim/cases', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json' },
@@ -258,18 +258,14 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
           .then(function (data) {
             if (!alive) return;
             var rows = Array.isArray(data) ? data : data && Array.isArray(data.cases) ? data.cases : [];
-            // Keep "the host answered null" (no run bound) distinct from "the host does not
-            // answer currentRun at all" (a legacy projection the owner row may stand in for).
-            var currentRun = data && typeof data === 'object' && !Array.isArray(data) && 'currentRun' in data
-              ? (typeof data.currentRun === 'string' ? data.currentRun : null)
-              : undefined;
+            var currentRun = !Array.isArray(data) && data && typeof data.currentRun === 'string' ? data.currentRun : null;
             setView({ loading: false, rows: rows, error: null, currentRun: currentRun });
           })
           .catch(function (error) {
             if (!alive) return;
             // Keep the last good rows: one failed refresh must not blank the
             // whole cases home while a single degraded row is being reported.
-            setView(function (current) { return { loading: false, rows: current.rows, error: error.message, currentRun: current.currentRun }; });
+            setView(function (current) { return { loading: false, rows: current.rows, error: error.message, currentRun: current.currentRun ?? null }; });
           });
         return function () { alive = false; };
       }, [key, refresh, version[0], sessionId]);
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 4325fe16..6a286e41 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -159,17 +159,11 @@ export function CaseCard(props) {
       // The current run is the session's bound run: the host resolves it from the
       // effective working directory (which a viewer session sets), so it wins over
       // the header cwd; the owner row remains the fallback.
-      // A host that answers `currentRun` — even with null — has spoken: null means
-      // "no run bound", not "fall back to the owner row". The owner row is only a
-      // fallback for a legacy projection that carries no `currentRun` key.
-      var hostBound = !!view && view.currentRun !== undefined;
-      var boundRun = hostBound ? view.currentRun : currentCwd;
-      if (!hostBound) {
-        for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
-          if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
-            boundRun = joined.cases[boundIndex].row.path;
-            break;
-          }
+      var boundRun = view.currentRun || currentCwd;
+      for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
+        if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
+          boundRun = joined.cases[boundIndex].row.path;
+          break;
         }
       }
       var groups = groupCases(joined.cases, boundRun);
@@ -183,7 +177,8 @@ export function CaseCard(props) {
               locale: props.locale,
               workspace: item.workspace,
               row: item.row,
-              current: Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun),
+              current: (props.sessionId && item.row.sessionId === props.sessionId)
+                || normalizePath(item.row.path) === normalizePath(boundRun),
               busy: opening.id === item.row.path,
               open: function () {
                 // The card disabled the button; the closure is guarded too, so a
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index a2808f9a..9e3564cb 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -214,9 +214,7 @@ async function casesRoute(ctx, req, res) {
       currentRun = null;
     }
   }
-  // Always answer the key: `null` means "the host resolved no binding", which a
-  // viewer surface must distinguish from a legacy payload that has no key at all.
-  send(res, 200, { cases, currentRun: currentRun ?? null });
+  send(res, 200, currentRun ? { cases, currentRun } : { cases });
 }
 
 /**
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs` (`Cases`, `CaseCard`)
- `tests/lib/cockpit/cockpit-cases.e2e.mjs`
- `tests/lib/cockpit/reachability.spec.mjs`

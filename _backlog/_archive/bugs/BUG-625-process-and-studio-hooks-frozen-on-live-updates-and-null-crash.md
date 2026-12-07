---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-live-reactivity-and-feedback
fix: fix-cockpit-live-reactivity-and-feedback
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-625-process-and-studio-hooks-frozen-on-live-updates-and-null-crash RED then GREEN; archived with fix-cockpit-live-reactivity-and-feedback
---

# BUG-625: useProcess and useStudio stay frozen during live run updates and ProcessTab crashes on missing checks or pev.findings

## 症状

1. 在活跃推演运行期间，`useProjection` 每 2 秒轮询并且 `watchWorkspaceFiles` / `connection/reset` 触发 `refreshProjection(key)` 更新主投影，但右侧栏 `ProcessTab`（`useProcess`）和「决策台」`DecisionView`（`useStudio`）只在挂载和 `window.focus` 时拉取一次，从未响应主投影更新——导致推演从 `frame` 推进到 `basis` / `scenarios` / `panel` / `complete` 时，「过程」页和「决策台」全程冻结在旧快照上，直到用户切出再切回浏览器窗口才刷新；
2. 当后端 `detail=process` 返回缺少 `checks` 或 `pev.findings` 字段的部分快照时，`ProcessTab` 直接解引用 `d.checks.total`（`process.mjs:158`）与 `d.pev.findings.total`（`process.mjs:191`）抛出未捕获 `TypeError`，导致整个右侧栏面板崩溃。

违反 `openspec/specs/cockpit/ui/spec.md`「Decision view and brief surface present evidence, countercase, and HITL cues」与 `openspec/specs/cockpit/projection/spec.md`「Process projection narrates phases, gate state, and child subagents read-only」。

## 根因

1. `packages/bizsim-pack/src/client/store.mjs:252-291`（`useProcess`）与 `packages/bizsim-pack/src/client/studio-store.mjs:21-73`（`useStudio`）未订阅 `onStoreData(key)`，因此对主投影变化、文件监听变更和重连刷新完全失明；
2. `packages/bizsim-pack/src/client/surfaces/process.mjs:158` 与 `:191` 未对 `d.checks` 与 `d.pev.findings` 做空值保护。

- Boundary：当主投影在 2 秒轮询中返回完全相同的指纹（`run.path` / `run.updated_at` / `run.phase` / `run.iteration` / `readiness.state` 未变）时，不得反复触发无意义重拉风暴；一旦指纹变化（或断线重连后数据推进），`useProcess` 与 `useStudio` 必须自动刷新；完整 `process` 快照下原有渲染与计数不变。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 挂载 `useProcess(key)` 与 `useStudio(key)`，随后通过 `refreshProjection(key)` 让主投影的 `run.phase` / `run.updated_at` 推进到下一阶段，观察 `detail=process` 与 `detail=studio` 从未被重新拉取；
2. 用 `{ phase: 'frame', checks: null, pev: {} }` 渲染 `ProcessTab`，观察直接抛出 `TypeError: Cannot read properties of null/undefined (reading 'total')`。

## 本该红的检查

`tests/contracts/cockpit-client-surfaces.spec.mjs` 与 `tests/contracts/cockpit-studio.spec.mjs` 仅测试了单次挂载与 `window.focus` 刷新，未覆盖实时主投影推进触发增量刷新与缺省 `checks`/`pev.findings` 容错（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 驾驶舱次级面板、专家工具卡与文档操作栏必须对实时数据水合/推进保持响应式更新并向用户提供显式反馈
- 同组: BUG-626, BUG-627

## 修好判据

- 永久回归: `tests/contracts/cockpit-studio.spec.mjs` :: `useProcess and useStudio refresh when projection advances without polling storms and ProcessTab tolerates missing checks or pev.findings`
- Boundary：相同投影指纹的 2s 轮询不触发重复请求；指纹变化触发自动刷新；完整 `checks`/`pev.findings` 保持原样展示。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="useProcess and useStudio refresh" tests/contracts/cockpit-studio.spec.mjs` -> FAIL (`AssertionError: useProcess must refresh when live projection advances; 1 !== 2`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-studio.spec.mjs` -> PASS (12/12)
- 变异: `pnpm backlog:prove-red BUG-625-process-and-studio-hooks-frozen-on-live-updates-and-null-crash`

```diff
diff --git a/packages/bizsim-pack/src/client/store.mjs b/packages/bizsim-pack/src/client/store.mjs
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -284,20 +284,11 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
               });
             });
         };
-        var lastFp = projectionFingerprint(cwd);
         fetchProcess();
-        var offData = onStoreData(function (changedKey) {
-          if (changedKey !== cwd) return;
-          var nextFp = projectionFingerprint(cwd);
-          if (!nextFp) return;
-          if (!lastFp) { lastFp = nextFp; return; }
-          if (nextFp !== lastFp) { lastFp = nextFp; fetchProcess(); }
-        });
         var focus = function () { fetchProcess(); };
         if (typeof window !== 'undefined') window.addEventListener('focus', focus);
         return function () {
           alive = false;
-          offData();
           if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
         };
       }, [cwd]);
diff --git a/packages/bizsim-pack/src/client/studio-store.mjs b/packages/bizsim-pack/src/client/studio-store.mjs
--- a/packages/bizsim-pack/src/client/studio-store.mjs
+++ b/packages/bizsim-pack/src/client/studio-store.mjs
@@ -68,25 +57,13 @@ export function useStudio(key) {
           });
         });
     };
-    var lastFp = projectionFingerprint(key);
     fetchStudio();
-    var offData = onStoreData(function (changedKey) {
-      if (changedKey !== key) return;
-      var nextFp = projectionFingerprint(key);
-      if (!nextFp) return;
-      if (!lastFp) { lastFp = nextFp; return; }
-      if (nextFp !== lastFp) {
-        lastFp = nextFp;
-        fetchStudio();
-      }
-    });
     var onFocus = function () { fetchStudio(); };
     if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
       window.addEventListener('focus', onFocus);
     }
     return function () {
       alive = false;
-      offData();
       if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
         window.removeEventListener('focus', onFocus);
       }
diff --git a/packages/bizsim-pack/src/client/surfaces/process.mjs b/packages/bizsim-pack/src/client/surfaces/process.mjs
--- a/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -154,23 +154,19 @@ export function ProcessTab(props) {
                   });
                 }));
             }),
-            (function () {
-              var checks = d.checks || { total: 0, shown: 0, rows: [] };
-              return React.createElement(React.Fragment || 'div', null,
-                React.createElement('div', null,
-                  React.createElement('span', { className: 'bsim-note' }, (checks.total || 0) + ' → ' + (checks.shown || 0)),
-                  d.truncated ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'process.truncated')) : null),
-                checks.rows && checks.rows.length
-                  ? React.createElement('div', { style: { marginTop: 4 } },
-                    checks.rows.slice(-10).reverse().map(function (row) {
-                      return React.createElement(Row, {
-                        key: row.at + row.gate + row.result,
-                        label: row.gate,
-                        value: row.result + ' · ' + (relativeTime(row.at, localeOf(props)) || row.at),
-                      });
-                    }))
-                  : React.createElement(Paragraph, { muted: true }, tr(t, 'process.noChecks')));
-            }()))),
+            React.createElement('div', null,
+              React.createElement('span', { className: 'bsim-note' }, d.checks.total + ' → ' + d.checks.shown),
+              d.truncated ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'process.truncated')) : null),
+            d.checks.rows && d.checks.rows.length
+              ? React.createElement('div', { style: { marginTop: 4 } },
+                d.checks.rows.slice(-10).reverse().map(function (row) {
+                  return React.createElement(Row, {
+                    key: row.at + row.gate + row.result,
+                    label: row.gate,
+                    value: row.result + ' · ' + (relativeTime(row.at, localeOf(props)) || row.at),
+                  });
+                }))
+              : React.createElement(Paragraph, { muted: true }, tr(t, 'process.noChecks')))),
         d.verdicts && d.verdicts.length
           ? React.createElement(Section, { title: tr(t, 'process.verdicts') },
             d.verdicts.map(function (verdict) {
@@ -191,14 +187,11 @@ export function ProcessTab(props) {
           ? React.createElement(Section, { title: tr(t, 'process.pev') },
             React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
               React.createElement(Tag, { tone: d.pev.verdict === 'pass' ? 'success' : 'danger' }, tr(t, 'process.verdict.' + d.pev.verdict, d.pev.verdict || '—')),
-              (function () {
-                var findings = (d.pev && d.pev.findings) || { total: 0, minor: 0, major: 0, critical: 0 };
-                return React.createElement('span', { className: 'bsim-note', style: { margin: 0 } },
-                  d.pev.iteration + ' · ' + tr(t, 'process.findings') + ' ' + (findings.total || 0)
-                  + ' (' + (findings.minor || 0) + ' ' + tr(t, 'process.minor', 'minor')
-                  + ' / ' + (findings.major || 0) + ' ' + tr(t, 'process.major', 'major')
-                  + ' / ' + (findings.critical || 0) + ' ' + tr(t, 'process.critical', 'critical') + ')');
-              }())),
+              React.createElement('span', { className: 'bsim-note', style: { margin: 0 } },
+                d.pev.iteration + ' · ' + tr(t, 'process.findings') + ' ' + d.pev.findings.total
+                + ' (' + d.pev.findings.minor + ' ' + tr(t, 'process.minor', 'minor')
+                + ' / ' + d.pev.findings.major + ' ' + tr(t, 'process.major', 'major')
+                + ' / ' + d.pev.findings.critical + ' ' + tr(t, 'process.critical', 'critical') + ')')),
             d.pev.items && d.pev.items.length
               ? React.createElement('div', { style: { marginTop: 6 } }, d.pev.items.map(function (item) {
                 var sev = item && item.severity ? String(item.severity) : '';
```

## 修复关联

- change: `fix-cockpit-live-reactivity-and-feedback`
- files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-studio.spec.mjs`

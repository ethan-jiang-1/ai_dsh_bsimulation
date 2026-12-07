---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-cases-hub-errors-empty-and-doc-nav
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-635: Cases empty state shows two competing primary CTAs, ignores custom workspace, and leaks not-a-case jargon

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中于已注册但尚无案件的自定义项目工作区（如 `CustomEmptyProject`）打开「案件」（Cases Hub）空态页时，同时出现三项违背零困惑原则的问题：
1. 顶部 `headBar` 渲染一个 `variant: "primary"` 的「开始新推演」，下方空态主体又渲染另一个 `variant: "primary"` 的「开启第一次商业推演」，存在两个互相竞争的主操作按钮；
2. 下方「开启第一次商业推演」按钮在已有自定义工作区时仍硬绑 `props.onUseDefaultWorkspace`——用户点击后会被悄然切离自己的项目目录、强行跳转并创建 `default-bsim-workspace`；
3. 页面底部额外打印工程术语噪音「另有工作区不是案件: 1」（`cases.notRun`），把用户正常的空项目目录误报为“不是案件的工作区”。

违反 `openspec/specs/cockpit/ui/spec.md`「Cases hub lists, groups, previews, and opens cases read-only」（「empty state speaks in commercial terms (`cases.empty`, no workspace/directory jargon), offers the primary action to start the first simulation」）。

## 根因

- Trigger：已注册至少 1 个自定义项目工作区且该工作区下尚无 `runs/case-*` 时挂载 `Cases`。
- Mechanism：`packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` 空态分支）没有区分「只有通用默认工作区（或无工作区）」与「已选择自定义项目工作区」：
  1. 空态未收敛 `headBar` 的 `newAction`，造成两个 primary 按钮并存；
  2. 空态主体优先选取 `props.onUseDefaultWorkspace` 而忽略 `hasCustomWorkspace` + `props.onNewSimulation`；
  3. 空态无条件渲染 `joined.notRun` 行，把未产生第一个案件的健康空工作区误显示为「另有工作区不是案件: 1」。
- Owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs`。
- Boundary：当仅挂载 DSH 通用默认工作区（`isDshDefaultWorkspacePath`）或没有任何有效工作区时，主按钮仍走 `onUseDefaultWorkspace` 切换到专属默认工作区；`joinCases` 函数本身对多工作区（含非项目目录与有案件工作区混排）的 `notRun` 计数语义保持不变；有 `>= 1` 个案件时顶部 `开始新推演` 主按钮保持可见。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 注册一个空项目工作区（`runs/` 尚不存在）并打开 `Cases`；
2. 观察页面同时出现两个 `primary` 按钮、「开启第一次商业推演」绑定到默认工作区切换逻辑、以及底部出现「另有工作区不是案件: 1」。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 未测试已注册空自定义工作区下 `Cases` 空态的按钮数量、主按钮归属与术语屏蔽（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 的错误归因、移动端错误反馈、零案件空态与文档跳转导航必须在所有视口与状态下保持诚实、清晰且不报错
- 同组: BUG-633, BUG-634, BUG-636

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: Cases empty state shows single primary CTA honoring registered custom workspace and hides workspace-not-a-case jargon
- Boundary：仅有 DSH 通用默认工作区时仍显示切入专属默认工作区主按钮；`joinCases` 的 `notRun` 对含错误/遗产运行目录的场景仍保持准确。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "Cases empty state shows single primary CTA honoring registered custom workspace and hides workspace-not-a-case jargon" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`expected [Array(1)] to have a length of +0 but got 1`)
- 后绿: 同一 Vitest 命令 -> PASS (`tests 1, pass 1, fail 0`)
- 变异: `pnpm backlog:prove-red BUG-635-cases-empty-state-competing-primaries-and-workspace-jargon`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -5,7 +5,6 @@
 import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
 import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf, unreadableRowHint } from '../cases.mjs';
 import { RunSetState, projectionState, useDefaultWorkspaceName } from '../helpers.mjs';
-import { isDshDefaultWorkspacePath } from './intake-actions.mjs';
 import { CaseCard, CasesNavIcon } from './case-card.mjs';
 export { CaseCard, CasesNavIcon };
 import { FinalLink, Section, Skeleton, StateBox } from '../primitives.mjs';
@@ -86,18 +85,6 @@
   });
 }
 
-function resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, busy, props) {
-  var action = hasCustomWorkspace
-    ? (typeof props.onNewSimulation === 'function' ? props.onNewSimulation : (typeof props.onUseDefaultWorkspace === 'function' ? props.onUseDefaultWorkspace : null))
-    : (typeof props.onUseDefaultWorkspace === 'function' ? props.onUseDefaultWorkspace : (typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null));
-  var label = busy
-    ? tr(t, 'settings.switchingWorkspace')
-    : (!hasCustomWorkspace && defaultWsName && defaultWsName !== 'default-bsim-workspace'
-      ? fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })
-      : tr(t, 'cases.startFirst'));
-  return { action: action, label: label };
-}
-
 export function Cases(props) {
   var t = props.t || function (key) { return key; };
   var resolvedSessionId = props.useSessions
@@ -186,13 +173,7 @@
   var defaultWsState = React.useState({ busy: false, error: null });
   var switchingDefault = defaultWsState[0];
   var setSwitchingDefault = defaultWsState[1];
-  var hasCustomWorkspace = loaded.items.some(function (w) {
-    return Boolean(w && w.path && !isDshDefaultWorkspacePath(w.path));
-  });
-  var hasAbnormalEmptyRow = Array.isArray(view.rows) && view.rows.some(function (r) {
-    return Boolean(r && (r.error || r.legacyRun));
-  });
-  var defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && !hasCustomWorkspace && typeof props.onUseDefaultWorkspace === 'function');
+  var defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && typeof props.onUseDefaultWorkspace === 'function');
   var pickActionRef = React.useRef(null);
   if (!pickActionRef.current) pickActionRef.current = createLatestAction();
   var mountedRef = React.useRef(true);
@@ -235,22 +216,19 @@
       });
     },
   }, tr(t, 'cases.newSession'));
-  var renderHeadBar = function (showNewAction) {
-    return React.createElement('div', { className: 'bsim-cases-head' },
-      React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10 } },
-        React.createElement('h1', null, tr(t, 'cases.title')),
-        count ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'cases.found').replace('{n}', String(count))) : null),
-      React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
-        React.createElement(DshButton, {
-          type: 'button',
-          variant: 'ghost',
-          size: 'sm',
-          onClick: retry,
-        }, tr(t, 'cases.refresh')),
-        showNewAction ? newAction : null));
-  };
-  var headBar = renderHeadBar(count > 0);
-  var wrapMaster = function (content, showNewAction) {
+  var headBar = React.createElement('div', { className: 'bsim-cases-head' },
+    React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10 } },
+      React.createElement('h1', null, tr(t, 'cases.title')),
+      count ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'cases.found').replace('{n}', String(count))) : null),
+    React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
+      React.createElement(DshButton, {
+        type: 'button',
+        variant: 'ghost',
+        size: 'sm',
+        onClick: retry,
+      }, tr(t, 'cases.refresh')),
+      newAction));
+  var wrapMaster = function (content) {
     return React.createElement('section', {
       className: 'bsim-cases-page',
       'aria-label': tr(t, 'cases.title'),
@@ -258,16 +236,21 @@
         if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null);
       },
     }, React.createElement('div', { className: 'bsim-cases-master' },
-      React.createElement('div', { className: 'bsim-cases-inner' }, renderHeadBar(showNewAction !== false), content)));
+      React.createElement('div', { className: 'bsim-cases-inner' }, headBar, content)));
   };
   if (!props.workspaces) return wrapMaster(React.createElement(StateBox, { error: true }, tr(t, 'cases.noService')));
   if (workspaceError) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)));
-  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null), false);
-  if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)), false);
+  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null));
+  if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)));
   if (joined.cases.length === 0) {
-    var emptyPrimary = resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, switchingDefault.busy, props);
-    var primaryStart = emptyPrimary.action;
-    var primaryLabel = emptyPrimary.label;
+    var primaryStart = typeof props.onUseDefaultWorkspace === 'function'
+      ? props.onUseDefaultWorkspace
+      : (typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null);
+    var primaryLabel = switchingDefault.busy
+      ? tr(t, 'settings.switchingWorkspace')
+      : (defaultWsName && defaultWsName !== 'default-bsim-workspace'
+        ? fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })
+        : tr(t, 'cases.startFirst'));
     return wrapMaster(React.createElement('div', null,
       React.createElement(StateBox, null, tr(t, 'cases.empty')),
       React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.entryHint')),
@@ -322,7 +305,7 @@
       switchingDefault.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.switchFailed') + ': ' + switchingDefault.error) : null,
       picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
       picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
-      joined.notRun && hasAbnormalEmptyRow ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null), false);
+      joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
   }
   var hostBound = !!view && view.currentRun !== undefined;
   var boundRun = hostBound ? view.currentRun : currentCwd;
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`

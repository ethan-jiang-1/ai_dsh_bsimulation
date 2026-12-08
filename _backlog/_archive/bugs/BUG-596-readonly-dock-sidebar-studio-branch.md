---
status: 已修
opened: 2026-12-06
severity: P1
fix: fix-readonly-viewer-surface-isolation
family: readonly-viewer-isolation
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: backlog:prove-red BUG-596-readonly-dock-sidebar-studio-branch RED then GREEN
---

# BUG-596: 只读复盘操作栏仍保留决策工作台按钮并把宽屏决策台挤入窄右栏

## 症状

违反 [openspec/specs/cockpit/ui/spec.md](../../openspec/specs/cockpit/ui/spec.md) 两项已定契约：
1. `Unified right-sidebar tab is read-only, discoverable, and session-local`：右栏主分段为 `brief | process` 且不应存在把宽屏 `DecisionView` 塞入窄右栏的幽灵 `decision` 分支（并要求商业用语为 `决策台` / `Decision Desk`）。
2. `Blank historical case viewer shows read-only handoff banner instead of active progress steps`：
   > "the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL, plus start a new Lead simulation) **rather than active-run step pills or broken sidebar studio buttons**"

在真实 DSH Web 页面中从「案件」打开已完成的历史案件（如 `case-whatif`）：
- 实际（打开时）：输入卡上方只读操作栏（`CaseProgressDock`）依然渲染「决策工作台」按钮（既保留已淘汰的旧词「决策工作台」，又违背 spec 中不得保留 sidebar studio 按钮的要求）。
- 实际（点击后）：右栏 `CockpitHub`（`isReadonlyViewer === true`）隐藏 `简报 | 过程` 分段，直接把宽屏 `DecisionView`（含双栏图表、敏感性试算 `WhatIfLab` 与「带参数回对话追问」按钮）塞进宽度仅 `575px`（默认更窄时 `~360px`）的右栏；同时主对话输入框处于只读锁定态且右栏无 `openView`，导致「带参数回对话追问」指向一个已锁定的只读输入框。

## 根因

- **Trigger**：只读历史案件处于非 `legacy` 且无待决 HITL（`canResumeInChat === false`）状态时。
- **Mechanism**：[packages/bizsim-pack/src/client/surfaces/ambient.mjs](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs) 中 `CaseProgressDock` 的只读分支仍保留 `!vm.legacy && ... openCockpitTab(props.sidebarRight, 'decision', props.sessionId)` 按钮，且 [dictionaries-zh.mjs](../../packages/bizsim-pack/src/client/dictionaries-zh.mjs) 的 `ambient.openStudio` 仍为「决策工作台」；同时 [cockpit-hub.mjs](../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs) 仍保留 `isReadonlyViewer` 下的 `decision` 嵌入分支。
- **Boundary**：仅收敛只读 `CaseProgressDock`（只保留打开「简报」或「在新建对话中继续回答」，加「开启全新商业推演」共 `<= 2` 按钮）及只读态下的 `DecisionView` 入口/写草稿边界；活跃非空白会话主画布的「决策台」Tab 与 `WhatIfLab` 必须保持完整可用。
- **Falsifier**：在真实 DSH 只读历史案件打开后，检查 `CaseProgressDock` 按钮列表若出现「决策工作台」或点击按钮将 `DecisionView` 嵌入 `[data-bizsim-shell="cockpit"]`，即证实缺陷仍存在。

## 复现

1. 启动隔离 DSH Web 服务（包含 `case-whatif`），Chrome 打开页面进入「案件」→ 点击 `case-whatif` 的「打开」。
2. 观察输入卡上方 `.bsim-dock--readonly` 按钮：`["决策工作台", "开启全新商业推演"]`。
3. 点击「决策工作台」，观察右侧 `[data-bizsim-shell="cockpit"]` 变为 `← 返回简报 / 决策台` 并嵌入 `.bsim-studio`（含带「带参数回对话追问」的 `.bsim-whatif-lab`），而中央输入框仍显示「当前为历史案件只读复盘模式」并锁定。

## 本该红的检查

- **缺失面（断言）**：`tests/contracts/cockpit-client.spec.mjs` 在 UX v8 `2/3` 中虽在描述里声明收敛只读动作、但未对 `CaseProgressDock` 非 legacy 只读态做「不得出现 `ambient.openStudio` / 不得向 `openCockpitTab` 传 `'decision'`」的负向断言；`cockpit-hub` 测试反而保留了 `isReadonlyViewer` 允许 `'decision'` 的兼容测试。

## 修复编组

- 编组: cluster
- 共同契约: 只读历史案件查看器（`view-model.mjs` `readonly_viewer` / `readonly_resumable_hitl`）在主输入区与右栏严格维持只读边界：只展示平静复盘操作栏（打开 `brief` 而非把宽屏 `DecisionView` 塞入窄右栏、不留旧词 `决策工作台`），且即使 `/bizsim/projection` 处于加载或报错态也绝不挂载空白接待台卡片与入口。
- 同组: BUG-596-readonly-dock-sidebar-studio-branch, BUG-597-quickstart-mounts-over-locked-viewer
- 不并组: BUG-595（设置页 CSS 级联）、BUG-598（Cases 默认工作区噪声）、BUG-599（H0 商业标题回退）、BUG-600/601（E2E 探针）分属不同契约家族。
- 落地顺序: 1/1
- rejected 检查: R-037（严守只读不写案件）、R-038（保留 DSH 原生 composer）、R-042（文案进双语字典）、R-043（走 rolldown 构建）、R-046（在 66 插件真实客户端运行时验证，不把 live Chrome 放进 `pnpm test`）。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy
- Boundary：活跃非空白会话主画布 `conversation.view` 中的 `决策台`（含 `WhatIfLab` 与 `带参数回对话追问`）及 `canResumeInChat` 的 HITL 续写路径不受影响。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "readonly case viewer dock opens brief" tests/contracts/dsh-whole-client.vitest.ts` -> `AssertionError: expected '决策工作台' to be '决策台'`（同时只读 dock 渲染 `ambient.openStudio` 打开 `section: 'decision'`，`CockpitHub` 将宽屏 `.bsim-studio` 塞入窄右栏）
- 后绿: 同一 Vitest 命令 -> `1 passed`；`cockpit-{client,intake-concierge,view-model}.spec.mjs` -> `104/104 pass`
- 变异: `pnpm backlog:prove-red BUG-596-readonly-dock-sidebar-studio-branch`

```diff
diff --git b/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs a/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
index 4622916b..3e60eccb 100644
--- b/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
@@ -46,7 +46,7 @@ export var EN_INTAKE = {
   'ambient.readonlyTag': 'Historical Case · Read-Only',
   'ambient.readonlyHint': 'Browse the brief and process on the right, or start a new simulation.',
   'ambient.startNewSim': 'Start new simulation',
-  'ambient.openStudio': 'Decision Desk',
+  'ambient.openStudio': 'Decision studio',
   'studio.loadError': 'Detailed studio data could not be loaded right now; the brief below remains readable.',
   'studio.partialError': 'Some studio artifacts failed validation: ',
   'md.code.copy': 'Copy code',
diff --git b/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs a/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
index 0db6aa3f..f79eeb20 100644
--- b/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
@@ -46,7 +46,7 @@ export var ZH_INTAKE = {
   'ambient.readonlyTag': '历史案件 · 只读复盘',
   'ambient.readonlyHint': '右侧可浏览决策简报与过程；如需开始新推演请点击「开启全新商业推演」。',
   'ambient.startNewSim': '开启全新商业推演',
-  'ambient.openStudio': '决策台',
+  'ambient.openStudio': '决策工作台',
   'studio.loadError': '推演工作台详细数据暂时无法加载；下方简报仍可浏览。',
   'studio.partialError': '部分工作台数据校验失败：',
   'md.code.copy': '复制代码',
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index aeb24dee..9e736ad2 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -202,12 +202,17 @@ export function CaseProgressDock(props) {
               variant: 'primary', size: 'sm',
               onClick: function () { props.onResumePendingCase(vm.runPath, vm.pendingHitl); },
             }, tr(t, 'viewer.resumePendingInChat'))
-            : (props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
+            : (!vm.legacy && props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
               ? React.createElement(DshButton, {
                 variant: 'ghost', size: 'sm',
-                onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
-              }, tr(t, 'ambient.openBrief'))
-              : null),
+                onClick: function () { openCockpitTab(props.sidebarRight, 'decision', props.sessionId); },
+              }, tr(t, 'ambient.openStudio'))
+              : (props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
+                ? React.createElement(DshButton, {
+                  variant: 'ghost', size: 'sm',
+                  onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
+                }, tr(t, 'ambient.openBrief'))
+                : null)),
           typeof props.onNewSimulation === 'function'
             ? React.createElement(DshButton, {
               variant: vm.canResumeInChat ? 'ghost' : 'primary', size: 'sm',
diff --git b/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs a/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
index bca364fd..697bba46 100644
--- b/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs
@@ -8,10 +8,11 @@ import { CockpitShell } from '../shell.mjs';
 import { cwdKey, useProjection } from '../store.mjs';
 import { tr } from '../style.mjs';
 import { Brief } from './brief.mjs';
+import { DecisionView } from './decision-studio.mjs';
 import { ProcessTab } from './process.mjs';
 import { SettingsTab } from './settings.mjs';
 
-var HUB_SECTIONS = ['brief', 'process', 'settings'];
+var HUB_SECTIONS = ['brief', 'decision', 'process', 'settings'];
 var hubInstanceSeq = 0;
 
 export function normalizeHubSection(value) {
@@ -36,8 +37,9 @@ function readNavigation(props, tabInfo) {
 
 /**
  * Unified right-sidebar BizSim workbench keeping orthogonal primary tabs
- * (`Brief | Process`) while allowing `settings` only as an explicit secondary
- * view with a one-click return bar (legacy `decision` maps back to `brief`).
+ * (`Brief | Process`) while allowing `settings` (and blank readonly-viewer
+ * `decision` where DSH hides main-canvas view tabs, BUG-549) only as explicit
+ * secondary views with a one-click return bar.
  */
 export function CockpitHub(props) {
   var t = props.t || function (key) { return key; };
@@ -52,6 +54,7 @@ export function CockpitHub(props) {
     })
     : undefined;
   var cwd = sessionInfo ? sessionInfo.cwd : undefined;
+  var isReadonlyViewer = Boolean((props.session && props.session.blank === true) || (sessionInfo && sessionInfo.blank === true));
   var proj = useProjection(cwdKey(props, cwd));
   var p = proj.data;
   var level = p && p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
@@ -78,15 +81,20 @@ export function CockpitHub(props) {
     { value: 'process', label: tr(t, 'process.title'), id: uid + '-tab-process', panelId: uid + '-panel-process' },
   ];
 
-  var effectiveSection = section === 'process' || section === 'settings' ? section : 'brief';
-  var isSecondary = effectiveSection === 'settings';
-  var secondaryTitle = tr(t, 'settings.title');
+  // Active non-blank sessions expose DSH's wide main-canvas Decision tab; only
+  // blank readonly viewers (where DSH hides conversation view tabs) fall back
+  // to secondary embedded DecisionView.
+  var effectiveSection = section === 'decision' && !isReadonlyViewer ? 'brief' : section;
+  var isSecondary = effectiveSection === 'settings' || effectiveSection === 'decision';
+  var secondaryTitle = effectiveSection === 'decision' ? tr(t, 'view.decision') : tr(t, 'settings.title');
   var childProps = Object.assign({}, props, { embedded: true });
-  var activePanel = effectiveSection === 'process'
-    ? React.createElement(ProcessTab, childProps)
-    : effectiveSection === 'settings'
-      ? React.createElement(SettingsTab, childProps)
-      : React.createElement(Brief, childProps);
+  var activePanel = effectiveSection === 'decision'
+    ? React.createElement(DecisionView, Object.assign({}, childProps, { cwd: cwd }))
+    : effectiveSection === 'process'
+      ? React.createElement(ProcessTab, childProps)
+      : effectiveSection === 'settings'
+        ? React.createElement(SettingsTab, childProps)
+        : React.createElement(Brief, childProps);
 
   return React.createElement(CockpitShell, {
     kind: 'cockpit',
```

## 修复关联

- Fix change: `openspec/changes/archive/2026-12-06-fix-readonly-viewer-surface-isolation`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`
- `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/dsh-whole-client.vitest.ts`
- `tests/contracts/cockpit-client.spec.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`

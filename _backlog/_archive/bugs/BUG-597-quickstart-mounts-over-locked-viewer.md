---
status: 已修
opened: 2026-12-06
severity: P1
fix: fix-readonly-viewer-surface-isolation
family: readonly-viewer-isolation
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: backlog:prove-red BUG-597-quickstart-mounts-over-locked-viewer RED then GREEN
---

# BUG-597: 损坏案件与加载中的只读会话仍显示空白接待台卡片并覆盖锁定输入框

## 症状

违反 [openspec/specs/cockpit/ui/spec.md](../../openspec/specs/cockpit/ui/spec.md) `Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only`：
> "the intake dock renders only on blank Lead sessions without a bound case"

在真实 DSH Web 页面中从「案件」打开 `assessment/DECISION.json` 损坏（或处于 `/bizsim/projection` 加载/报错态）的只读历史案件（如 `case-malformed`）时：
- 预期：该会话已经绑定至 `case-malformed` 且输入框被 `installReadOnlyViewerComposerLock` 锁定为只读复盘模式，不应渲染面向全新空白会话的 3 张接待台卡片（「提交计划书 / 资料包」、「只有一个商业想法」、「1 分钟看完整示例」）。
- 实际：`.bsim-intake-strip`（3 张空白引导卡片）与锁定提示「当前为历史案件只读复盘模式；如需继续决策或开始新推演，请使用上方复盘操作栏。」同时渲染在输入框上方（实测截图可见上方既无只读操作栏、又出现空白引导卡片，点击「只有一个商业想法」或「1 分钟看完整示例」会尝试向只读锁定输入框写入草稿或发起提交）。

## 根因

- **Trigger**：用户打开一个绑定到案件的只读空白会话（`session.blank === true`，`workingDirectory` 已指向某 `runs/case-*` 或已被 `markViewSession` 标记），且 `/bizsim/projection` 尚在加载中、返回错误或返回降级错误态。
- **Mechanism**：[packages/bizsim-pack/src/client/surfaces/quickstart.mjs](../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs) 中 `QuickstartDock` 仅用 `hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error)` 判断是否挂载，而**未**使用 [view-model.mjs](../../packages/bizsim-pack/src/client/view-model.mjs) 的 `deriveSessionMode` / `capabilities.showIntakeStrip`（或 `composerBlock`、`isRunBoundWorkingDir`、`viewSessions`）。因此在投影尚未就绪或 `view.data.error` 为真时，`QuickstartDock` 误判为空白引导态，与 `installReadOnlyViewerComposerLock` 产生竞态/错配。
- **Boundary**：真正的 `blank_intake`（`blank === true` 且未绑定案件、未进入只读预览、未 `composerBlock`）Lead 会话必须正常显示 3 张接待台卡片与 `default-workspace` 提示；普通非 BizSim 空白会话仍保持静默或只读工作区提示。
- **Falsifier**：在 `session.blank === true` 且 `projectionValues.workingDirectory = '/ws/runs/case-malformed'`（或 `view.loading === true` / `view.data.error`）下渲染 `QuickstartDock`，若返回非 `null` DOM，即证实缺陷仍存在。

## 复现

1. 在包含 `case-malformed`（`assessment/DECISION.json` 为截断 JSON `{"call":`）的工作区启动 DSH Web。
2. 打开「案件」并点击 `case-malformed` 的「打开」。
3. 观察对话页中央：`QuickstartDock` 的 3 张引导卡片（「商业推演幕僚接待台 / 提交计划书 / 只有一个商业想法 / 1 分钟看完整示例」）渲染在已显示「当前为历史案件只读复盘模式」的锁定输入框正上方，且此时右侧投影尚在加载骨架态。

## 本该红的检查

- **缺失面（断言 / 空间）**：`tests/contracts/cockpit-intake-concierge.spec.mjs` 测试了 `hasBoundRun` 为真时 `QuickstartDock` 隐藏，但未测试「`session.blank === true` + `workingDirectory` 已绑至 `runs/...`（或 `composerBlock` 已锁定 / `projection` 尚在 `loading` 或 `error`）」这一真实只读开案过渡态。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-596-readonly-dock-sidebar-studio-branch
- 同组: BUG-596-readonly-dock-sidebar-studio-branch
- 不并组: 与 BUG-595（CSS 级联）、BUG-598（Cases 工作区标签）、BUG-599（H0 商业标题）、BUG-600/601（E2E 探针）分属不同契约家族。
- rejected 检查: R-038（保留 DSH 原生 composer，仅通过 `deriveSessionMode`/`sessionCapabilities` 守卫 `QuickstartDock` 与同族 `HeroOptionsEntry`/`ImportFolderEntry`）、R-043、R-046。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored
- Boundary：真正未绑案的 `blank_intake` Lead 会话正常渲染 `QuickstartDock` 三卡、`HeroOptionsEntry`、`ImportFolderEntry` 与 `default-workspace` 切换提示（含通用 `composerBlock` 下的 demo 降级）。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "QuickstartDock and sibling intake controls stay hidden" tests/contracts/dsh-whole-client.vitest.ts` -> `AssertionError: expected <section class="bsim-intake-strip"> to be null`
- 后绿: 同一 Vitest 命令 -> `1 passed`；`cockpit-{client,intake-concierge,view-model}.spec.mjs` -> `104/104 pass`
- 变异: `pnpm backlog:prove-red BUG-597-quickstart-mounts-over-locked-viewer`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
index 7a875d1c..ad89622b 100644
--- b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -7,8 +7,6 @@ import { DshButton, dshIcon } from '../dsh-primitives.mjs';
 import { pickDirectoryFromHost } from '../helpers.mjs';
 import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
 import { tr } from '../style.mjs';
-import { deriveSessionMode, sessionCapabilities } from '../view-model.mjs';
-import { isViewSession, subscribeViewSessions } from './viewer-lock.mjs';
 
 var intakeBySession = {};
 var intakeListeners = [];
@@ -335,31 +333,6 @@ export function importFolderForSession(opts) {
   });
 }
 
-/** Single-owner guard for blank-intake surfaces (`QuickstartDock`, `HeroOptionsEntry`, `ImportFolderEntry`). */
-export function canShowBlankIntake(opts) {
-  var propSession = opts.propSession;
-  var hookSession = opts.hookSession;
-  var isBlank = Boolean((propSession && propSession.blank === true) || (hookSession && hookSession.blank === true));
-  if (!isBlank) return false;
-  var wd = (hookSession && hookSession.projectionValues && hookSession.projectionValues.workingDirectory)
-    || (propSession && propSession.projectionValues && propSession.projectionValues.workingDirectory)
-    || (typeof opts.hookWorkingDir === 'string' ? opts.hookWorkingDir : '');
-  var readonlyLocked = Boolean(
-    opts.composerBlock
-    && opts.t
-    && opts.composerBlock.reason === tr(opts.t, 'viewer.composerBlocked'),
-  );
-  var mode = deriveSessionMode({
-    session: { blank: true },
-    isViewed: isViewSession(opts.sid),
-    workingDirectory: wd,
-    cwd: opts.cwd,
-    projection: opts.view && opts.view.data ? opts.view.data : null,
-    readonly: readonlyLocked,
-  });
-  return sessionCapabilities(mode).showIntakeStrip;
-}
-
 /** Compact native `conversation.input.left` button for blank sessions without a bound case. */
 export function ImportFolderEntry(props) {
   var t = props.t || function (k) { return k; };
@@ -374,29 +347,18 @@ export function ImportFolderEntry(props) {
   var hookPreset = typeof props.useProjection === 'function'
     ? props.useProjection('agentPreset')
     : undefined;
-  var hookWorkingDir = typeof props.useProjection === 'function'
-    ? props.useProjection('workingDirectory')
-    : undefined;
   var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
   var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
   var intake = useIntakeState(sid);
 
   React.useEffect(function () {
-    var unsubPreset = subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
-    var unsubView = subscribeViewSessions(function () { setTick(function (v) { return v + 1; }); });
-    return function () { unsubPreset(); unsubView(); };
+    return subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
   }, []);
 
-  var allowIntake = canShowBlankIntake({
-    sid: sid,
-    propSession: props.session,
-    hookSession: hookSession,
-    hookWorkingDir: hookWorkingDir,
-    cwd: cwd,
-    view: view,
-    t: t,
-  });
-  if (!allowIntake || isQuickstartGuideActive(sid)) return null;
+  var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
+
+  if (!isBlank || isQuickstartGuideActive(sid)) return null;
+  if (view && view.data && view.data.run && !view.data.error) return null;
   var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
     || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
     || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
diff --git b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
index 23b2557b..f64037e8 100644
--- b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -8,7 +8,6 @@ import { settingsEntry, useLocaleValue, useRunSettings } from '../settings.mjs';
 import { cwdKey, onStoreReset, useCases, useProjection } from '../store.mjs';
 import { fill, tr } from '../style.mjs';
 import {
-  canShowBlankIntake,
   clearHeroLeadActive,
   clearIntakeState,
   intakeErrorKey,
@@ -22,7 +21,6 @@ import {
   subscribeHostDefaultPreset,
   useIntakeState,
 } from './intake-actions.mjs';
-import { subscribeViewSessions } from './viewer-lock.mjs';
 
 var dismissedBySession = {};
 
@@ -181,9 +179,6 @@ export function QuickstartDock(props) {
   var hookPreset = typeof props.useProjection === 'function'
     ? props.useProjection('agentPreset')
     : undefined;
-  var hookWorkingDir = typeof props.useProjection === 'function'
-    ? props.useProjection('workingDirectory')
-    : undefined;
 
   var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
   var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
@@ -192,26 +187,11 @@ export function QuickstartDock(props) {
   var defaultWsName = useDefaultWorkspaceName(isDefaultWs);
 
   React.useEffect(function () {
-    var unsubPreset = subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
-    var unsubView = subscribeViewSessions(function () { setTick(function (v) { return v + 1; }); });
-    return function () { unsubPreset(); unsubView(); };
+    return subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
   }, []);
 
-  var hookComposerBlock = typeof props.useComposerBlock === 'function'
-    ? props.useComposerBlock(function (s) { return s; })
-    : undefined;
-  var composerBlock = props.composerBlock !== undefined ? props.composerBlock : hookComposerBlock;
-
-  var allowIntake = canShowBlankIntake({
-    sid: sid,
-    propSession: props.session,
-    hookSession: hookSession,
-    hookWorkingDir: hookWorkingDir,
-    cwd: cwd,
-    view: view,
-    composerBlock: composerBlock,
-    t: t,
-  });
+  var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
+  var hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error);
   var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
     || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
     || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
@@ -227,11 +207,16 @@ export function QuickstartDock(props) {
   }
 
   React.useEffect(function () {
-    if (!allowIntake) return undefined;
+    if (!isBlank || hasBoundRun) return undefined;
     var heroKey = sid || '__hero__';
     setHeroLeadActive(heroKey, isLead);
     return function () { clearHeroLeadActive(heroKey); };
-  }, [allowIntake, sid, isLead]);
+  }, [isBlank, hasBoundRun, sid, isLead]);
+
+  var hookComposerBlock = typeof props.useComposerBlock === 'function'
+    ? props.useComposerBlock(function (s) { return s; })
+    : undefined;
+  var composerBlock = props.composerBlock !== undefined ? props.composerBlock : hookComposerBlock;
 
   var dismissed = Boolean(sid && dismissedBySession[sid]);
   var draft = props.input && typeof props.input.draft === 'string'
@@ -248,14 +233,14 @@ export function QuickstartDock(props) {
   var hasDraft = String(draft).trim() !== '';
   var hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || Boolean(intake && intake.status === 'ready');
   var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
-  var showEmptyGuide = allowIntake && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;
+  var showEmptyGuide = isBlank && !hasBoundRun && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;
 
   React.useEffect(function () {
     setQuickstartGuideActive(sid, showEmptyGuide);
     return function () { setQuickstartGuideActive(sid, false); };
   }, [sid, showEmptyGuide]);
 
-  if (!allowIntake) return null;
+  if (!isBlank || hasBoundRun) return null;
   if (dismissed && !intake && !isDefaultWs) return null;
 
   var showNonLeadDefaultWsCue = Boolean(!isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function');
@@ -354,7 +339,6 @@ export function HeroOptionsEntry(props) {
     ? props.useSessions(function (state) { return sid && state && state.byId ? state.byId[sid] : null; })
     : null;
   var hookPreset = props && typeof props.useProjection === 'function' ? props.useProjection('agentPreset') : undefined;
-  var hookWorkingDir = props && typeof props.useProjection === 'function' ? props.useProjection('workingDirectory') : undefined;
   var cwd = (hookSession && hookSession.cwd) || (props && props.session && props.session.cwd) || (props && props.cwd) || '';
   var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
   var casesView = useCases(props && props.workspaces);
@@ -362,20 +346,12 @@ export function HeroOptionsEntry(props) {
   var runView = useRunSettings(cwd, locale);
 
   React.useEffect(function () {
-    var unsubPreset = subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
-    var unsubView = subscribeViewSessions(function () { setTick(function (v) { return v + 1; }); });
-    return function () { unsubPreset(); unsubView(); };
+    return subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
   }, []);
 
-  if (!canShowBlankIntake({
-    sid: sid,
-    propSession: props && props.session,
-    hookSession: hookSession,
-    hookWorkingDir: hookWorkingDir,
-    cwd: cwd,
-    view: view,
-    t: t,
-  })) return null;
+  var isBlank = Boolean((props && props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
+  var hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error);
+  if (!isBlank || hasBoundRun) return null;
 
   var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
     || (props && props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
diff --git b/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs a/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
index 1a64eb73..a7612596 100644
--- b/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
@@ -12,20 +12,6 @@ export function markViewSession(sessionId, active) {
   if (!sessionId) return;
   if (active) viewSessions[sessionId] = true;
   else delete viewSessions[sessionId];
-  notifyComposerBlockSyncers();
-}
-
-export function isViewSession(sessionId) {
-  return Boolean(sessionId && viewSessions[sessionId]);
-}
-
-export function subscribeViewSessions(fn) {
-  if (typeof fn !== 'function') return function () {};
-  composerBlockSyncers.push(fn);
-  return function () {
-    var idx = composerBlockSyncers.indexOf(fn);
-    if (idx >= 0) composerBlockSyncers.splice(idx, 1);
-  };
 }
 
 export function getViewSessionsMap() {
diff --git b/packages/bizsim-pack/src/client/view-model.mjs a/packages/bizsim-pack/src/client/view-model.mjs
index abf9baf9..56c2447e 100644
--- b/packages/bizsim-pack/src/client/view-model.mjs
+++ a/packages/bizsim-pack/src/client/view-model.mjs
@@ -62,7 +62,7 @@ export function deriveSessionMode(options) {
   var cwd = opts.cwd !== undefined ? opts.cwd : (session ? session.cwd : '');
   var isBlank = Boolean(session && session.blank === true);
   var projection = opts.projection && typeof opts.projection === 'object' ? opts.projection : null;
-  var hasProjectionRun = Boolean(projection && projection.run);
+  var hasProjectionRun = Boolean(projection && projection.run && !projection.error);
   var isReadonly = Boolean(
     opts.readonly
     || (isBlank && (Boolean(opts.isViewed) || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun)),
```

## 修复关联

- Fix change: `openspec/changes/archive/2026-12-06-fix-readonly-viewer-surface-isolation`
- 单一守卫：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`（`canShowBlankIntake` + `ImportFolderEntry`）
- 同族扫面：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`（`QuickstartDock` + `HeroOptionsEntry`）
- `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`（`isViewSession` + `subscribeViewSessions`）
- `packages/bizsim-pack/src/client/view-model.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/dsh-whole-client.vitest.ts`

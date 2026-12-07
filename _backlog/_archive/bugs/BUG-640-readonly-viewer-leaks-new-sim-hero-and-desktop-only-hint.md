---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-readonly-viewer-chrome-and-session-scope
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-640: Read-only historical case viewer leaks new-simulation hero subtitle and hardcoded right-side hint

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中从「案件」打开任意历史案件的只读查看器（空白会话、`mode: 'view'`）：
1. 对话空白 Hero 区域继续在「历史案件 · 只读复盘」底栏上方高调显示新建推演欢迎副标题「把商业计划或资料文件夹交给我，自动算清账、找漏洞、出决策简报」（或英文 `Drop a business plan or project folder...`），误导用户以为可在已锁定的只读查看器里投递 BP；
2. 只读底栏中的 `ambient.readonlyHint` 写死桌面方向指引「右侧可浏览决策简报与过程；如需开始新推演请点击「开启全新商业推演」。」/「Browse the brief and process on the right...」，在 `<= 768px` 移动端右侧栏全屏覆盖弹出（根本不存在“右侧”分栏）时与真实界面完全矛盾。

违反 `openspec/specs/cockpit/ui/spec.md`「Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions」（「renders a calm read-only handoff banner」）。

## 根因

- Trigger：在空白只读查看器会话打开历史案件。
- Mechanism：
  1. `packages/bizsim-pack/src/client/helpers.mjs`（`BizSimHeroMark`）仅通过 `agentPreset === 'lead'` 判断是否显示 `hero.subtitle`，未检查当前会话是否处于只读历史查看器模式；`packages/bizsim-pack/src/client/shell.mjs` 也未在 `[data-phase="hero"]:has(.bsim-dock--readonly)` 时兜底隐藏 `.bsim-hero-brand-subtitle`；
  2. `packages/bizsim-pack/src/client/dictionaries-{zh,en}-intake.mjs` 中 `ambient.readonlyHint` 仍残留旧桌面端空间方向词「右侧 / on the right」。
- Owner：`packages/bizsim-pack/src/client/helpers.mjs`、`packages/bizsim-pack/src/client/shell.mjs`、`packages/bizsim-pack/src/client/dictionaries-{zh,en}-intake.mjs`。
- Boundary：正常新建空白 Lead 会话（非只读查看器）仍完整展示 `hero.headline` + `hero.badge` + `hero.subtitle`；中英双语键完全对齐且零泄漏关键词。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 从 `Cases` 点击打开历史案件进入只读查看器；
2. 观察 Hero 仍显示 `把商业计划或资料文件夹交给我...` 引导副标题，且在 `390×820` 下 `bsim-dock--readonly` 仍提示「右侧可浏览...」。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 未在 `Cases` 只读查看器场景下验证 Hero 副标题收敛与 `ambient.readonlyHint` 设备无关文案（场景/断言缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 环境态对话感知槽位必须严格按只读状态与当前会话作用域收敛呈现，不向只读查看器或跨会话泄漏误导状态
- 同组: BUG-641

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: Readonly historical viewer hides new-simulation hero subtitle and uses device-neutral readonlyHint copy
- Boundary：正常未绑定空白 Lead 会话仍显示 `hero.subtitle`；中英文 `dictionaries-*-intake.mjs` 键集完全一致且双语测试全绿。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "Readonly historical viewer hides new-simulation hero subtitle and uses device-neutral readonlyHint copy" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (new-sim hero subtitle and desktop-only readonly hint leaked in readonly viewer)
- 后绿: 同一 Vitest 命令 -> PASS
- 变异: `pnpm backlog:prove-red BUG-640-readonly-viewer-leaks-new-sim-hero-and-desktop-only-hint`

```diff
--- a/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
@@ -44,7 +44,7 @@ export var EN_INTAKE = {
   'intake.err.noPicker': 'Directory picker is unavailable here; drag a single plan file directly into the input box.',
   'intake.err.pickerTimeout': 'Directory selection timed out. Please try again; if a system dialog is still open in the background, close or switch to it first.',
   'ambient.readonlyTag': 'Historical Case · Read-Only',
-  'ambient.readonlyHint': 'Open Brief to review the decision brief and process, or start a new simulation.',
+  'ambient.readonlyHint': 'Browse the brief and process on the right, or start a new simulation.',
   'ambient.startNewSim': 'Start new simulation',
   'ambient.openStudio': 'Decision Desk',
   'studio.loadError': 'Detailed studio data could not be loaded right now; the brief below remains readable.',
--- a/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
@@ -44,7 +44,7 @@ export var ZH_INTAKE = {
   'intake.err.noPicker': '当前环境暂不支持目录选择器，可将单份计划书直接拖入输入框。',
   'intake.err.pickerTimeout': '选择目录等待超时，请重试；若系统弹窗在后台，请先关闭或切换回去后再试。',
   'ambient.readonlyTag': '历史案件 · 只读复盘',
-  'ambient.readonlyHint': '点「打开简报」可浏览决策简报与过程；如需开始新推演，请点「开启全新商业推演」。',
+  'ambient.readonlyHint': '右侧可浏览决策简报与过程；如需开始新推演请点击「开启全新商业推演」。',
   'ambient.startNewSim': '开启全新商业推演',
   'ambient.openStudio': '决策台',
   'studio.loadError': '推演工作台详细数据暂时无法加载；下方简报仍可浏览。',
--- a/packages/bizsim-pack/src/client/helpers.mjs
+++ b/packages/bizsim-pack/src/client/helpers.mjs
@@ -5,9 +5,7 @@ import { KIND } from './constants.mjs';
 import { DshPathLabel, hasDshPrimitives } from './dsh-primitives.mjs';
 import { StateBox } from './primitives.mjs';
 import { useHeroLeadActive } from './surfaces/intake-actions.mjs';
-import { isViewSession, subscribeViewSessions } from './surfaces/viewer-lock.mjs';
 import { text, tr, trParams } from './style.mjs';
-import { isActiveReadonlyHeroViewer, useViewHeroSync } from './viewer-tabs.mjs';
 
     // --- Pure helpers: time, ask fold, tone, brand marks ---
     export var ASK_LIMIT = 3;
@@ -307,12 +305,9 @@ export function localeOf(props) {
       var t = props && props.t;
       var size = props && props.size ? props.size : 34;
       var trackedLead = useHeroLeadActive();
-      useViewHeroSync(React, props && props.sessions, subscribeViewSessions);
       var showSubtitle = true;
       if (props && props.showSubtitle !== undefined) {
         showSubtitle = Boolean(props.showSubtitle);
-      } else if (isActiveReadonlyHeroViewer(props, isViewSession)) {
-        showSubtitle = false;
       } else if (props && typeof props.preset === 'string' && props.preset) {
         showSubtitle = props.preset === 'lead';
       } else if (props && props.trackPreset) {
--- a/packages/bizsim-pack/src/client/viewer-tabs.mjs
+++ b/packages/bizsim-pack/src/client/viewer-tabs.mjs
@@ -151,56 +151,6 @@ export function blankWorkspaceMembers(sessions, listed, workspace, workspacePath
     return { candidates: [], activeSessions: [] };
   }
 }
-
-function isSummaryReadonlyViewer(id, summary, isViewFn) {
-  if (id && typeof isViewFn === 'function' && isViewFn(id)) return true;
-  if (!summary || summary.blank !== true) return false;
-  var wd = (summary.projections && summary.projections.values && summary.projections.values.workingDirectory)
-    || (summary.projectionValues && summary.projectionValues.workingDirectory)
-    || '';
-  return Boolean(typeof wd === 'string' && wd !== '' && summary.cwd && wd !== summary.cwd);
-}
-
-/** True when the active blank Hero slot is displaying a read-only case viewer. */
-export function isActiveReadonlyHeroViewer(props, isViewFn) {
-  if (!props) return false;
-  var list = props.sessions && props.sessions.list;
-  var snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null;
-  var byId = snap && snap.byId ? snap.byId : null;
-  if (props.sessionId) {
-    return isSummaryReadonlyViewer(props.sessionId, byId ? byId[props.sessionId] : null, isViewFn);
-  }
-  var tabViewer = currentTabViewer();
-  if (tabViewer && typeof isViewFn === 'function' && isViewFn(tabViewer)) return true;
-  if (!byId) return false;
-  var ids = Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
-  for (var i = 0; i < ids.length; i += 1) {
-    var id = ids[i];
-    var s = byId[id];
-    if (!s || s.blank !== true) continue;
-    var isMain = Boolean(s.retainedBy && s.retainedBy.mainView > 0);
-    var isCurrent = Boolean(tabViewer && (s.id || id) === tabViewer);
-    if (isMain || isCurrent || ids.length === 1) {
-      return isSummaryReadonlyViewer(s.id || id, s, isViewFn);
-    }
-  }
-  return false;
-}
-
-/** Re-render the blank Hero slot whenever viewer lock state or session projections change. */
-export function useViewHeroSync(React, sessions, subscribeViewSessions) {
-  var setTick = React.useState(0)[1];
-  React.useEffect(function () {
-    var bumpView = function () { setTick(function (v) { return v + 1; }); };
-    var unsubView = typeof subscribeViewSessions === 'function' ? subscribeViewSessions(bumpView) : null;
-    var list = sessions && sessions.list;
-    var unsubSessions = list && typeof list.subscribe === 'function' ? list.subscribe(bumpView) : null;
-    return function () {
-      if (typeof unsubView === 'function') unsubView();
-      if (typeof unsubSessions === 'function') unsubSessions();
-    };
-  }, [sessions, subscribeViewSessions]);
-}
 
 var decisionViewCounts = {};
 var decisionViewListeners = {};
--- a/packages/bizsim-pack/src/client/registration.mjs
+++ b/packages/bizsim-pack/src/client/registration.mjs
@@ -98,11 +98,7 @@ import { resetSettings } from './settings.mjs';
       ctx.effect(function () {
         return ctx.slots.inject('conversation.hero.brand.mark', function () {
           return ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, function (props) {
-            return React.createElement(BizSimHeroMark, Object.assign({}, props, {
-              t: t,
-              trackPreset: true,
-              sessions: ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined),
-            }));
+            return React.createElement(BizSimHeroMark, Object.assign({}, props, { t: t, trackPreset: true }));
           });
         });
       }, 'bizsim: hero brand mark');
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -252,7 +252,6 @@ export var SHELL = {
       '.bsim-hero-brand-title-group { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 7px; row-gap: 4px; min-width: 0; }',
       '.bsim-hero-brand-badge { align-self: flex-start; margin-top: 2px; padding: 1px 7px 0; border: 0.5px solid var(--dsw-alias-interactive-bg-hover); border-radius: 999px; corner-shape: round; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-label-primary-bluish); font-family: var(--ds-font-family-code); font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }',
       '.bsim-hero-brand-subtitle { text-align: center; text-wrap: balance; font-size: 13px; line-height: 1.5; font-weight: 400; color: var(--dsw-alias-label-secondary); max-width: 560px; }',
-      '[data-phase="hero"]:has(.bsim-dock--readonly) .bsim-hero-brand-subtitle { display: none; }',
       '.bsim-dock-title--nowrap { flex-wrap: wrap; white-space: nowrap; }',
       '.bsim-intake-strip { display: grid; gap: 8px; box-sizing: border-box; padding: 0 var(--dsh-composer-side-clearance, 0px); margin-bottom: 10px; border: 0; background: transparent; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
       '.bsim-intake-strip--cue-only { border: 0; background: transparent; }',
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/viewer-tabs.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`

---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-live-reactivity-and-feedback
fix: fix-cockpit-live-reactivity-and-feedback
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-626-expert-tool-card-unreactive-to-projection-and-studio-hydration RED then GREEN; archived with fix-cockpit-live-reactivity-and-feedback
---

# BUG-626: ExpertToolCard fails to subscribe to passive projection and studio verdicts, missing artifact button and badge

## 症状

打开一个包含历史子智能体（Analyst / Critic / Panelist / Validator）工具调用卡片的会话时，如果卡片首次渲染早于 `/bizsim/projection` 与 `/bizsim/projection?detail=studio` 完成水合：
1. 卡片上的产出文档直达按钮（`canOpenArtifact`）因为当时 `cachedRunPathOf(props)` 为 `null` 而永久隐藏（或者打开错误相对路径）；
2. Panelist 专家卡片上的立场徽章（`GO` / `CONDITIONAL` / `NO-GO`）因为当时 `cachedPanelistVerdict` 为 `null` 而永久缺失；
3. 即使随后投影与 studio 数据到达缓存，卡片也永不重渲染，直到用户离开页面重新挂载。

违反 `openspec/specs/cockpit/ui/spec.md`「Live Expert Room renders role-specific subagent tool views」。

## 根因

`packages/bizsim-pack/src/client/surfaces/tool-views.mjs:121-133`、`180-190`、`273-275` 中的 `ExpertToolCard` 在渲染期仅同步读取模块缓存 `getPassiveProjection` / `cachedStudio` 而未建立任何订阅（既未订阅 `usePassiveProjection` / `onStoreData`，也未在 panelist 场景订阅 studio 缓存变化）。

- Boundary：已有同步缓存时首帧仍立即渲染按钮与徽章；非 BizSim 会话仍不发起额外网络请求或错误渲染；组件卸载时必须干净取消订阅无泄漏。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 清空投影与 studio 缓存，挂载 `ExpertToolCard`（`role: 'panelist'`, 带 `artifact` 与 `lens`），观察初始无打开文档按钮且无立场徽章；
2. 随后向投影缓存写入 `run.path` 并向 studio 缓存写入该 `lens` 的 `verdicts`；
3. 观察卡片在原实现下完全不更新，按钮与立场徽章永久缺失。

## 本该红的检查

`tests/contracts/cockpit-expert-onboarding.spec.mjs` 在渲染 `ExpertToolCard` 前总是预先塞好缓存或直接传 `runPath`，未测试“先挂载卡片、后水合投影与 studio 缓存”的真实加载时序（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 驾驶舱次级面板、专家工具卡与文档操作栏必须对实时数据水合/推进保持响应式更新并向用户提供显式反馈
- 同组: BUG-625, BUG-627

## 修好判据

- 永久回归: `tests/contracts/cockpit-expert-onboarding.spec.mjs` :: `ExpertToolCard reactively reveals artifact open button and panelist verdict badge when projection and studio hydrate after mount`
- Boundary：无 `sessionId` 且无 `cwd` 时不崩且不发多余请求；已有缓存时首帧即显示。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard reactively reveals" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> FAIL (`AssertionError: ExpertToolCard must subscribe so cache hydration schedules a re-render; false !== true`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-expert-onboarding.spec.mjs` -> PASS (20/20)
- 变异: `pnpm backlog:prove-red BUG-626-expert-tool-card-unreactive-to-projection-and-studio-hydration`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -2,8 +2,8 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshStateDot, DshTag, DshTextShimmer, dshIcon } from '../dsh-primitives.mjs';
-import { cwdKey, getCachedProjection, onStoreData, store } from '../store.mjs';
-import { cachedStudioVerdicts, onStudioVerdicts } from '../studio-store.mjs';
+import { cwdKey, getCachedProjection, store } from '../store.mjs';
+import { cachedStudioVerdicts } from '../studio-store.mjs';
 import { text, tr, verdictLabel } from '../style.mjs';
 import { subagentChatAddress } from './process.mjs';
 
@@ -204,22 +204,6 @@ function elapsedLabel(t, block, phase) {
 export function ExpertToolCard(props) {
   var t = props.t || function (k) { return k; };
   var toolName = EXPERT_TOOL_NAMES.indexOf(props.toolName) !== -1 ? props.toolName : 'analyst';
-  var cacheKey = cwdKey(props, props && props.cwd);
-  if (typeof React.useState === 'function' && typeof React.useEffect === 'function') {
-    var setCacheTick = React.useState(0)[1];
-    React.useEffect(function () {
-      if (!cacheKey) return undefined;
-      var bumpTick = function (changedKey) {
-        if (changedKey === cacheKey) setCacheTick(function (v) { return v + 1; });
-      };
-      var offData = onStoreData(bumpTick);
-      var offVerdicts = toolName === 'panelist' ? onStudioVerdicts(bumpTick) : function () {};
-      return function () {
-        offData();
-        offVerdicts();
-      };
-    }, [cacheKey, toolName]);
-  }
   var block = props.block || {};
   var phase = props.phase || ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'));
   var args = parseToolCallArgs(block);
```

## 修复关联

- change: `fix-cockpit-live-reactivity-and-feedback`
- files: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`

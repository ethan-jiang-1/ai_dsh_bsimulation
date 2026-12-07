---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-cases-viewer-lifecycle-and-honesty
fix: fix-cases-viewer-lifecycle-and-honesty
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-623-readonly-not-ready-brief-lies-simulation-in-progress RED then GREEN; archived with fix-cases-viewer-lifecycle-and-honesty
---

# BUG-623: Readonly historical not_ready case falsely displays simulation-in-progress heading in briefNotReady

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中，从「案件」打开或预览一个尚未完结（`readiness.state === 'not_ready'`，例如停留在 `intake`/`frame`）的只读历史案件时，界面左右自相矛盾：
- 中间复盘条明确提示「历史案件 · 只读复盘 — 原对话已结束」；
- 右侧栏 `Brief`（及 `CaseDetailPane` 预览）顶部却醒目显示**「正在推进商业推演」**（`"Simulation in progress"`），误导用户以为后台仍在运行并苦等结果。

违反 `openspec/specs/cockpit/ui/spec.md`「Decision view and brief surface present evidence, countercase, and HITL cues」中如实呈现案件生命周期状态的要求。

## 根因

`packages/bizsim-pack/src/client/surfaces/brief.mjs:55` 计算：
```js
var isLive = Boolean(p.run && p.run.phase && p.run.phase !== 'closed');
```
完全忽略了 `props.readonly`！只读复盘模式（`isBlankViewer === true`）与 `CaseDetailPane` 预览中，原会话已结束且不存在活动 Agent，但只要历史 `state.json` 停留在非 `closed` 阶段，就会误判 `isLive = true` 并展示 `brief.inProgress`。

- Boundary：真正活跃的非只读会话（`readonly !== true`）处于进行中阶段时仍须显示 `brief.inProgress` 与 `info` 标签；只读历史案件或 `phase === 'closed'` 时须显示 `brief.notReady` 与 `neutral` 标签。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 用 `readiness.state = 'not_ready'`、`run.phase = 'frame'` 且 `readonly: true` 渲染 `briefNotReady`（或在实时 Chrome 中从「案件」打开未完结的历史案件）；
2. 观察标题显示「正在推进商业推演」（`brief.inProgress`）而非「简报尚未生成」（`brief.notReady`）。

## 本该红的检查

`tests/contracts/cockpit-client-surfaces.spec.mjs` 仅测试了非只读会话的 `not_ready` 活进度展示，未验证 `readonly: true` 下 `briefNotReady` 禁止宣称「正在推进商业推演」（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 与只读历史案件的会话生命周期、被动元信息、空态/键盘交互与进度文案必须一致且诚实
- 同组: BUG-621, BUG-622, BUG-624

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `briefNotReady does not claim simulation is in progress when rendered in readonly mode`
- Boundary：非只读活跃会话仍显示 `brief.inProgress`；只读历史案件显示 `brief.notReady`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="briefNotReady does not claim" tests/contracts/cockpit-client-surfaces.spec.mjs` -> FAIL (`AssertionError: readonly not_ready case must show brief.notReady; actual rendered "正在推进商业推演"`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-client-surfaces.spec.mjs` -> PASS (16/16)
- 变异: `pnpm backlog:prove-red BUG-623-readonly-not-ready-brief-lies-simulation-in-progress`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/brief.mjs b/packages/bizsim-pack/src/client/surfaces/brief.mjs
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -52,7 +52,7 @@ function objectRows(value) {
       });
       if (humanItems.length === 0) humanItems.push('brief.missingOther');
       var phase = p.run && p.run.phase ? tr(t, 'phase.' + p.run.phase, p.run.phase) : null;
-      var isLive = !props.readonly && Boolean(p.run && p.run.phase && p.run.phase !== 'closed');
+      var isLive = Boolean(p.run && p.run.phase && p.run.phase !== 'closed');
       var question = p.run && typeof p.run.question === 'string' && p.run.question.trim() ? p.run.question.trim() : null;
       var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
       var liveSteps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
```

## 修复关联

- change: `fix-cases-viewer-lifecycle-and-honesty`
- files: `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client-surfaces.spec.mjs`

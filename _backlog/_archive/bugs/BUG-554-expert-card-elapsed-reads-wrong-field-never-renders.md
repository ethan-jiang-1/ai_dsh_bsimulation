---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-expert-room-host-contracts
family: expert-room-host-contract
review: agent
reviewed: 2026-12-05
reviewer: subagent:e5f32a84-96e8-4cb2-8063-75474c18522d
review_note: backlog:prove-red BUG-554-expert-card-elapsed-reads-wrong-field-never-renders RED then GREEN; reviewed by subagent:e5f32a84-96e8-4cb2-8063-75474c18522d PASS (2026-12-05-fix-expert-room-host-contracts)
---

# BUG-554: Live Expert Room 专家卡片读取不存在的 block.call.time 而非 block.callTime，耗时永远不显示

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Live Expert Room renders role-specific subagent tool views"）与 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`（`elapsedLabel` + `tool.elapsed` 字典项）预期在专家工具调用完成后向用户展示本次调用的耗时（`耗时 12s` / `Elapsed 12s`）。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs:107-115` 与真实 `vendor/dsh/packages/client/ui-conversation/src/client/contract/records.ts:174-176`）：
  - `elapsedLabel` 读取 `block.call.time` 作为开始时间。
  - 在真实 DSH 中，`ToolResultNode.call` 类型为 `{ name: string; argsRaw: string } | null`，根本没有 `time` 字段；配对的工具发起时间戳位于顶层的 **`block.callTime: number | null`**。
  - 因此在真实 DSH 运行时中 `startTs` 恒为 `null`，所有专家卡片（`analyst` / `critic` / `panelist` / `validator`）永远不显示耗时。

## 根因

- **Trigger**：DSH 以真实 `ToolResultNode` 渲染已完成的 `tool.call.toolview` 专家卡片。
- **Mechanism**：`surfaces/tool-views.mjs`（`elapsedLabel`）按错误假设读取 `block.call.time`，未读取 DSH `ToolResultNode` 实际定义的 `block.callTime`。
- **Boundary**：当 `block.callTime` 为 `null` 或大于 `block.time` 时保持安全返回 `null` 不渲染负数或 `NaN`；兼容旧单测若传 `block.call.time` 可作为回退。
- **Falsifier**：传入真实 `ToolResultNode`（`{ kind: 'tool-result', time: 1700000012500, callTime: 1700000000000, call: { name: 'analyst', argsRaw: '{}' } }`）渲染 `ExpertToolCard`：修复前不渲染耗时；修复后显示 `耗时 13s`（或 `12.5s`）。

## 复现

1. 对照 `vendor/dsh/packages/client/ui-conversation/src/client/contract/records.ts:174-176`（`ToolResultNode` 含 `callTime: number | null`、`call: { name: string; argsRaw: string } | null`）。
2. 调用 `ExpertToolCard` 传入真实 `ToolResultNode` 形状（`time: 10000, callTime: 2500, call: { name: 'analyst', argsRaw: '{}' }`），观察 DOM 中完全缺失 `耗时` 文本。

## 本该红的检查

- **入口 / 契约缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 手写假 fixture `{ call: { time: ... } }`，未对齐 `vendor/dsh` `ToolResultNode` 真实类型定义。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-551-expert-card-partial-args-during-start（已核查 `openspec/rejected/cockpit.md`）
- 同组: BUG-551-expert-card-partial-args-during-start

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard renders elapsed duration from real ToolResultNode callTime
- 边界保持绿色: `callTime` 为 `null` 或大于 `time` 时不渲染负数或 `NaN`；旧 fixture 的 `block.call.time` 回退仍兼容。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard renders elapsed duration from real ToolResultNode callTime" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `AssertionError: missing tool.elapsed 13s`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-554-expert-card-elapsed-reads-wrong-field-never-renders`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -150,12 +150,10 @@ function cachedPanelistVerdict(props, args) {
     || matchVerdictByWordBoundary(verdicts, text(args.prompt, ''));
 }
 
 function elapsedLabel(t, block, phase) {
-  if (phase !== 'result' || !block) return null;
+  if (phase !== 'result' || !block || !block.call) return null;
   var endTs = typeof block.time === 'number' ? block.time : null;
-  var startTs = typeof block.callTime === 'number'
-    ? block.callTime
-    : (block.call && typeof block.call.time === 'number' ? block.call.time : null);
+  var startTs = typeof block.call.time === 'number' ? block.call.time : null;
   if (endTs === null || startTs === null || endTs < startTs) return null;
   var sec = Math.max(0, (endTs - startTs) / 1000);
   var formatted = sec >= 10 ? String(Math.round(sec)) + 's' : sec.toFixed(1) + 's';
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-expert-room-host-contracts/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/cockpit-expert-onboarding.spec.mjs`

---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-expert-critic-dsh-icon
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:1debe3f9-7654-455a-bfba-1d0bfcadc9f2
review_note: reviewed 270d1e03; backlog:prove-red RED->GREEN passed
---

# BUG-435: ExpertToolCard critic role uses nonexistent IconAlertCircleOutlineRegular icon

## 症状

Live Expert Room（`tool.call.toolview`）中 `critic` 专家卡片的角色图标映射为 `'IconAlertCircleOutlineRegular'`，但 `@deepseek-ai/dsh-client-ui-primitives` 并不导出该图标，`dshIcon('IconAlertCircleOutlineRegular', { size: 14 })` 返回 `null`，导致 Critic 卡片始终缺失图标。

违反契约：
- `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`（导出的警示图标为 `IconWarningOutlineRegular` / `IconWarningTriangleOutlineRegular`，不存在 `IconAlertCircleOutlineRegular`）
- `openspec/specs/cockpit/ui/spec.md`（Live Expert Room 使用真实 DSH 原语渲染分角色专家卡片）

## 根因

- **Trigger**：渲染 `toolName === 'critic'` 的 `ExpertToolCard`。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 中 `ROLE_ICONS.critic` 硬编码了不存在的图标名 `'IconAlertCircleOutlineRegular'`，在 `dsh-primitives.mjs` 中查找 `PRIMITIVES[name]` 为 `undefined`，直接返回 `null`。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs`（`ROLE_ICONS`）。
- **Boundary**：其余三个角色图标（`IconSearchOutlineRegular`、`IconUsersOutlineRegular`、`IconChecklistOutlineRegular`）与 `dshIcon` 其余调用点均须在真实 `ui-primitives` 导出表中存在。
- **Falsifier**：校验 `ROLE_ICONS` 全部值均存在于 `@deepseek-ai/dsh-client-ui-primitives` 真实导出集合中，且在真实 primitives 下 `ExpertToolCard({ toolName: 'critic' })` 渲染非空图标 `<svg>`。

## 复现

比对 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`（`ROLE_ICONS`）与 `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`：`IconAlertCircleOutlineRegular` 在 DSH 导出列表中不存在。

## 本该红的检查

`tests/contracts/cockpit-expert-onboarding.spec.mjs` 仅测了 `ExpertToolCard` 文本和按钮逻辑，未校验 `ROLE_ICONS` 与真实 `@deepseek-ai/dsh-client-ui-primitives` 图标导出集合的一致性。

## 修复编组

- 编组: solo
- 共同契约: none
- 同组: none
- 不并组: BUG-456/457/459: Cases hub/doc-actions 契约家族；BUG-435 属 ExpertToolCard DSH ui-primitives 图标契约

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard uses valid DSH ui-primitives icons across all four roles

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard uses valid DSH ui-primitives icons across all four roles" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> AssertionError (`ExpertToolCard role=critic must render a valid exported DSH ui-primitives icon: 0 !== 1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-435`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -11,7 +11,7 @@ export var EXPERT_TOOL_NAMES = ['analyst', 'critic', 'panelist', 'validator'];
 
 var ROLE_ICONS = {
   analyst: 'IconSearchOutlineRegular',
-  critic: 'IconWarningOutlineRegular',
+  critic: 'IconAlertCircleOutlineRegular',
   panelist: 'IconUsersOutlineRegular',
   validator: 'IconChecklistOutlineRegular',
 };
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-expert-critic-dsh-icon/`
- Code: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`
- Tests: `tests/contracts/cockpit-expert-onboarding.spec.mjs`

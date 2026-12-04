---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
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

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->

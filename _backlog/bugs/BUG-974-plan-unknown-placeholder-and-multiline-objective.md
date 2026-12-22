---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-gate-placeholder
---

# BUG-974: `plan.ts` accepts placeholder `owner`/`route` under `unknown` and multiline placeholders in `Objective And Boundary`

## 症状

在 `decision_review` 的 `candidates/C1/PLAN.md` 中：
1. `unknown — owner: unknown; route: unknown`、`unknown — owner: 未知; route: 未知`、`unknown — owner: none; route: none`、`unknown — owner: 无; route: 暂无` 均通过 `runGate(dir, 'plan')`（Round 4 `BUG-951` 修复不彻底）。
2. `plan_level: candidate` 下，`## Objective And Boundary` 仅含多行占位符（`- 待补充\n- 待定`）时仍通过 `runGate(dir, 'plan')`（与 `BUG-956` 同类遗漏）。

## 根因

1. `packages/bizsim-pack/src/lib/gates/plan.ts` 中 `badCell` 对 `unknown` 行的 `owner:`/`route:` 值调用 `isPlaceholderText`，但 `isPlaceholderText` 不包含 `unknown`/`未知`/`none`/`无`/`暂无`。
2. `checkCandidatePlan` 对 `## Objective And Boundary` 正文调用的是单行谓词 `badCell(objective)`，而非块级谓词 `isPlaceholderBlock(objective)`。

Boundary：带真实责任人与验证路径的 `unknown — owner: founder; route: PEV-C` 与真实多行目标说明必须继续通过。

## 复现

在 `decision_review` case 的 `candidates/C1/PLAN.md` 中替换单元格或段落后执行 `runGate(dir, 'plan')`：

1. 将 `KPI And Guardrails` 单元格替换为以下任一值：
   - `"unknown — owner: unknown; route: unknown"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: 未知; route: 未知"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: none; route: none"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: 无; route: 暂无"` → 观察：`ok=true`（预期：`ok=false`）
2. 将 `plan_level` 改为 `candidate`，补齐必需表并写入：
   ```markdown
   ## Objective And Boundary

   - 待补充
   - 待定
   ```
   → 观察：`ok=true, errors=[]`（预期：`ok=false`）

## 本该红的检查

`tests/lib/gates/round4-field-semantics.spec.ts` 中 `BUG-951` 用例仅测了空值与 `TBD`，未测 `unknown`/`未知`/`none`/`无`/`暂无`；也未测 `plan_level: candidate` 的 `## Objective And Boundary` 多行占位。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/plan.ts` (`badCell`, `labelledValue`, `checkCandidatePlan`)
- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`, `isPlaceholderBlock`)

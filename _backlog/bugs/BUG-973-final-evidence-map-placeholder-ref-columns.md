---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-gate-placeholder
---

# BUG-973: `final.ts` `checkSourceMap()` allows all-placeholder reference columns in `Evidence map`

## 症状

`deliverables/FINAL.md` 的 `## Evidence map` 表中，只要 `claim` 列是非占位文本，即使 `basis`、`judgment`、`decision`、`evidence` 四列全部填入占位符（`—`、`N/A`、`placeholder`），`runGate(dir, 'final')` 仍返回 `ok: true`。

## 根因

`packages/bizsim-pack/src/lib/gates/final.ts` 的 `checkSourceMap` 仅对 `claim` 列调用了 `isPlaceholderText(claim)`；对其余列 `cells.slice(1)` 只判断 `!cell.trim()`（非空字符），未校验是否全部为占位符。

Boundary：只要引用列中至少有一列包含真实的非占位引用（例如 `basis` 为 `B-001`、其余为 `—` 或 `none`），该行必须继续通过。

## 复现

在有效 `FINAL.md` 的 `## Evidence map` 中将 `| summary | ... |` 行替换为以下任一行并执行 `runGate(dir, 'final')`：

- `| Real claim | — | — | — | — |` → 观察：`ok=true`（预期：`ok=false`）
- `| Real claim | N/A | N/A | N/A | N/A |` → 观察：`ok=true`（预期：`ok=false`）
- `| Real claim | placeholder | placeholder | placeholder | placeholder |` → 观察：`ok=true`（预期：`ok=false`）

## 本该红的检查

`BUG-919` 仅针对 `claim` 列补充了占位检查，`BUG-956` 仅覆盖了 `Key judgments` 多行占位，均未覆盖 `Evidence map` 其余四列全占位。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL Evidence map rejects rows where all reference columns are placeholders`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts` (`checkSourceMap`)
- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`)

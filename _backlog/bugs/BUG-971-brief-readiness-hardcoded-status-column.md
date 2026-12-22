---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-gate-column-lookup
---

# BUG-971: `brief-readiness.ts` `judgmentState()` hardcodes `cells[6]` instead of header lookup

## 症状

在 `assessment/DECISIONS.md` 中合法重排表头列顺序后，`judgmentState(runDir)` 双向失真：所有行 `status` 均为 `accepted` 时误报 `'draft'`；行 `status` 为 `draft` 或 `rejected` 但第 7 列（索引 6）恰好为 `'accepted'` 时误报 `'settled'`。

## 根因

`packages/bizsim-pack/src/lib/brief-readiness.ts` 的 `judgmentState` 直接硬编码 `cells[6]` 读取状态列，未像 `packages/bizsim-pack/src/lib/gates/final.ts`（`BUG-757`）和 `packages/bizsim-pack/src/lib/gates/sources.ts`（`BUG-953`）那样通过 `registerTable(doc)` + `registerColumn(headers, 'status')` 按表头名称定位列索引。

Boundary：规范列顺序下 `status` 位于索引 6 时的 `'draft'` / `'settled'` 结果，以及缺失表头时保持 `'draft'` 的 fail-closed 行为必须不变。

## 复现

写入重排后的 `assessment/DECISIONS.md` 并调用 `judgmentState(runDir)`：

1. `| D-ID | claim / judgment | status | basis_refs | evidence_refs | confidence | reviewer | impact | plan_effect |`
   `| D-001 | Seat pricing holds | accepted | B-001 | SRC-1 | medium | human:founder | high | base |`
   → 观察：`'draft'`（预期：`'settled'`）
2. `| D-ID | claim / judgment | status | basis_refs | evidence_refs | confidence | plan_effect | reviewer | impact |`
   `| D-001 | Seat pricing holds | draft | B-001 | SRC-1 | medium | accepted | human:founder | high |`
   → 观察：`'settled'`（预期：`'draft'`）
3. 同上表头，`status` 为 `rejected`、第 7 列为 `accepted`
   → 观察：`'settled'`（预期：`'draft'`）

## 本该红的检查

`tests/lib/gates/` 中 `judgmentState` 测试仅使用了规范列顺序，`BUG-757` 与 `BUG-953` 修复时漏扫了 `brief-readiness.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 所有读取 Markdown 登记表/台账表的 gate 与 readiness 计算必须按表头名称解析列索引，禁止硬编码列位置。
- 同组: `BUG-971`, `BUG-975`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `judgmentState resolves status column by header after reorder`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-readiness.ts` (`judgmentState`)
- `packages/bizsim-pack/src/lib/document.ts` (`registerTable`, `registerColumn`)
- `packages/bizsim-pack/src/lib/gates/final.ts`

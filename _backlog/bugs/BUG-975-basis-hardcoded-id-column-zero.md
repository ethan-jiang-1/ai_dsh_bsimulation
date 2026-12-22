---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-gate-column-lookup
---

# BUG-975: `basis.ts` hardcodes `basis_id` at column 0 in cross-table parity check

## 症状

在 `basis/BASIS.md` 的 `## Basis Items` 表中合法重排列顺序（将 `basis_id` 与 `role` 互换）后，`runGate(runDir, 'basis')` 误报 `B-001 is missing from the Markdown tables`。

## 根因

`packages/bizsim-pack/src/lib/gates/basis.ts` 的 `checkBasisInner` 在主表循环中已按表头名称正确解析 `basis_id` 并收集到 `markdownIds`；但跨表一致性检查却调用 `registerRows(parseDocument(text), /^B-\d+$/).map(cells => cells[0] ?? '')`，硬编码了 `cells[0]` 为 `basis_id`，忽略了表头列位置。

Boundary：规范列顺序下跨表（例如冲突表）对 `B-*` 的检查必须继续生效。

## 复现

在一个正常通过 `basis` 门禁的 case 上：
- 重排前（`| basis_id | role | ...`）：`runGate(dir, 'basis')` → `ok=true, errors=[]`
- 将 `## Basis Items` 表头与数据行的第 0 列、第 1 列互换（`| role | basis_id | ...`）：
  `runGate(dir, 'basis')` → 观察：`ok=false, errors=["B-001 is missing from the Markdown tables"]`（预期：`ok=true`）

## 本该红的检查

现有 `basis` 测试未覆盖重排 `## Basis Items` 列顺序的场景。

## 修复编组

- 编组: cluster
- 共同契约: 所有读取 Markdown 登记表/台账表的 gate 与 readiness 计算必须按表头名称解析列索引，禁止硬编码列位置。
- 同组: `BUG-971`, `BUG-975`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `basis gate accepts reordered Basis Items columns`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/basis.ts` (`checkBasisInner`)
- `packages/bizsim-pack/src/lib/document.ts` (`registerRows`, `registerTable`)

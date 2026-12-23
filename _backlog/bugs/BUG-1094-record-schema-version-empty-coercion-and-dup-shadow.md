---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1094: recordSchemaVersionOf coerces empty cell to 0, accepts negatives, and shadows duplicate rows

## 症状

In `RUN_RECORD.md`, an empty `run_schema_version` cell returns `0` (not `null`), negative `-5` is accepted, and duplicate `run_schema_version` rows (`12`, `99`) silently return `12`.

## 根因

`packages/bizsim-pack/src/lib/state.ts` (`recordSchemaVersionOf`) uses `.find(...)` and `Number(row?.[1])` (`Number("") === 0`), with no positivity check or duplicate-row check. Boundary: valid single positive integer version rows continue returning that integer.

## 复现

- Empty cell `""` → `recordSchemaVersionOf`: `0`
- Duplicate rows (`12`, `99`) → `12`
- Negative `-5` → `-5`

## 本该红的检查

`RE-51` Gate 02 空白强转与重复 ID 遮蔽测试未覆盖 `recordSchemaVersionOf`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/run/state-schema.spec.ts（待修时落测） :: `rejects empty, negative, and duplicate run_schema_version rows`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts` (`recordSchemaVersionOf`)
- 来源：Round 7 Hunter #3。

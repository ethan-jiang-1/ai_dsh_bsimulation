---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1101: validateCrux allows non-array refs on non-verified rows and duplicate crux ids

## 症状

`validateBrief` returns `[]` for `DECISION.json` containing duplicate `crux[].id` (`"C1"`, `"C1"`) and non-array `refs` (`12345`, `"not-an-array"`) on `not_verified`/`rejected` rows.

## 根因

`packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`) guards `if (Array.isArray(rawRefs) && ...)` without rejecting present non-array values, and deduplicates `claim` text without checking duplicate `item.id`. Boundary: omitted/empty arrays on `not_verified`/`rejected` remain valid.

## 复现

Two crux rows both with `id: "C1"`, `refs: 12345` (`not_verified`) and `refs: "not-an-array"` (`rejected`):
- `validateBrief` → `[]`.

## 本该红的检查

`brief-core` schema 校验测试缺少重复 `crux[].id` 与非数组 `refs` 反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/gates/brief.spec.ts（待修时落测） :: `rejects duplicate crux ids and non-array crux refs`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`)
- 来源：Round 7 Hunter #3。

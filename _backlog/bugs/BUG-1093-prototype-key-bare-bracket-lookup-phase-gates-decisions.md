---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-prototype-key-lookup
---

# BUG-1093: Bare bracket lookups in phase-gates.ts and decisions.ts throw or return false on prototype keys

## 症状

`phaseGates("quick_review", "constructor")` throws `TypeError: row.all is not iterable`, `gateApplies("toString", 9)` returns `false` (instead of `true`), and `decisionRejection(..., "constructor", "x")` throws `TypeError: allowed.includes is not a function`.

## 根因

`packages/bizsim-pack/src/lib/gates/phase-gates.ts` (`GATE_MIN_SCHEMA[gate]`, `PHASE_GATES[target]`) and `packages/bizsim-pack/src/lib/decisions.ts` (`DECISION_PHASES[type]`) use bare bracket indexing on plain objects without `Object.hasOwn`. Boundary: valid gate/phase/decision names remain unchanged.

## 复现

- `phaseGates("quick_review", "constructor")` → throws `TypeError: row.all is not iterable`
- `gateApplies("toString", 9)` → `false` (expected `true`)
- `gateApplies("valueOf", 9)` → `false`
- `decisionRejection(..., "constructor", "x")` → throws `TypeError: allowed.includes is not a function`

## 本该红的检查

缺少针对 `phaseGates`、`gateApplies`、`decisionRejection` 的原型键属性测试。

## 修复编组

- 编组: cluster
- 共同契约: Keyed lookups against untrusted or external string keys (`question.id`, gate/phase/decision names) must use `Object.hasOwn` or `Map` rather than bare object bracket indexing.
- 同组: BUG-1073, BUG-1093

## 修好判据

- 永久回归: `tests/lib/run/phase-graph.spec.ts` :: `handles prototype keys safely in phaseGates, gateApplies, and decisionRejection`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/phase-gates.ts`
- `packages/bizsim-pack/src/lib/decisions.ts`
- 来源：Round 7 Hunter #3。

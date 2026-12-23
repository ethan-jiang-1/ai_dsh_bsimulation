---
status: 修就绪
opened: 2026-12-23
severity: P0
source: gate
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
---

# BUG-1114: lint-ruleset levelOf coerces numeric ESLint severities (0, 1, [1]) to error, hiding silent downgrades

## 症状

Oxlint honors numeric ESLint severities (`0` = off, `1` = warn, `2` = error, including `[1]`). Changing `.oxlintrc.json` rules from `"error"` to `0` or `[1]` silences real diagnostics (`exit=0`) while `rulesetProblems` reports `[]`.

## 根因

`checks/quality/lint-ruleset.ts` (`levelOf`, `normalizeRuleset`, `readLiveRuleset`, `rulesetProblems`) returns `"error"` whenever `typeof value !== "string"`. Boundary: standard string severities `"off"`/`"warn"`/`"error"` keep their exact mapping.

## 复现

- Real `oxlint` on `var x = 1; let y = 2; console.log(x, y);` with `{"rules":{"no-var":0,"prefer-const":[1]}}` → `no-var` emits 0 diagnostics, `exit=0`.
- `normalizeRuleset` maps both `0` and `[1]` to `"error"`; `rulesetProblems(tracked, live)` → `[]`.

## 本该红的检查

`lint-ruleset` 测试未覆盖数字/数组严重度（`0`/`1`/`[0]`/`[1]`）。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/gates/lint-ruleset.test.ts` :: `maps or rejects numeric ESLint rule severities instead of coercing to error`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/quality/lint-ruleset.ts` (`levelOf`, `normalizeRuleset`, `readLiveRuleset`, `rulesetProblems`)
- 来源：Round 7 Hunter #5（RE-51 Gate 05 元校验审计）。

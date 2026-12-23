---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
---

# BUG-1120: skipErrors silently ignores skipped tests when laneOf(file) returns null

## 症状

Whenever JUnit `classname` fails to resolve to a known lane (display name, unnormalized path), `laneOf(file)` returns `null` and `skipErrors` skips it instead of failing the run.

## 根因

`checks/test/run.ts` (`skipErrors`) writes `if (!spec?.required) continue`, treating unknown lane (`undefined`) identically to optional lane. Boundary: explicit non-required lanes keep existing policy.

## 复现

XML `<testsuite name="display-name"><testcase classname="display-name" name="a"><skipped/></testcase></testsuite>`:
- `skippedByFile(xml)` → `[["display-name", 1]]`, `laneOf("display-name")` → `null` → silently ignored.

## 本该红的检查

缺少针对 `skipErrors` 未知/无法解析 `classname` 的 fail-closed 测试。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/test/coverage-scope.test.ts` :: `fails closed on skipped cases with unresolved lane identity`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/test/run.ts` (`skipErrors`)
- 来源：Round 7 Hunter #5（RE-51 Gate 05 未知枚举审计）。

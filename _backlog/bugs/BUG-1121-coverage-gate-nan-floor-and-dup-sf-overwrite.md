---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
---

# BUG-1121: coverage-gate skips branchFloor when NaN/null and lets duplicate SF: records overwrite uncovered lines

## 症状

`coverageProblems` silently skips branch floor enforcement when `branchFloor`/`clientBranchFloor` is `NaN`/`null`/`undefined`, and `new Map(records.map(r => [r.file, r]))` lets a later passing duplicate `SF:` overwrite an earlier failing record.

## 根因

`checks/quality/coverage-gate.ts` (`byFile`, `branchFloor`) checks `typeof branchFloor === "number" && Number.isFinite(branchFloor)` without failing on non-finite floors, and uses last-write-wins for duplicate `SF:`. Boundary: valid finite floors and unique `SF:` entries stay unchanged.

## 复现

- `branchFloor: Number.NaN` with `0%` branch coverage (`brf: 10, brh: 0`) → `[]`.
- Duplicate `SF:` (1st `DA:1,0; DA:2,0`, 2nd `DA:1,1; DA:2,1`) with `maxUncovered: 0` → drops the 2 uncovered lines from record #1.

## 本该红的检查

`coverage-gate.test.ts` 未覆盖 `NaN` floor 与重复 `SF:` 覆盖场景。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/quality/coverage-gate.test.ts` :: `rejects non-finite branch floors and duplicate SF records`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/quality/coverage-gate.ts` (`byFile`, `branchFloor`)
- 来源：Round 7 Hunter #5。

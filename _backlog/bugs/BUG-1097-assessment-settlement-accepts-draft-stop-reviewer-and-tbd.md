---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1097: checkSettlement accepts draft/stop DEC-* reviewer and TBD placeholder cells in assessment/DECISIONS.md

## 症状

A v5+ `assessment/DECISIONS.md` row filled with `"TBD"` across required columns and citing a `draft` `stop` decision (`DEC-001`) passes `checkAssessment` cleanly (`{ ok: true, errors: [] }`).

## 根因

`packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`) checks only `ledger.some(row => row.id === reviewerText)` (ignoring `status`/`option`) and `!value.trim()` (ignoring `isPlaceholderText`). Boundary: confirmed non-stop reviewer rows with real content pass.

## 复现

`decisions/DECISIONS.md` = `DEC-001 | review_route | reviewed | stop | none | user | draft | NOT confirmed`; `assessment/DECISIONS.md` = `D-1 | TBD | TBD | SRC-1 | TBD | TBD | accepted | DEC-001 | TBD`:
- `checkAssessment` → `{"ok":true,"errors":[]}`

## 本该红的检查

`checkAssessment` 测试缺少 `draft`/`stop` reviewer 与全 `TBD` 占位符反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/gates/assessment.spec.ts（待修时落测） :: `rejects draft/stop reviewers and TBD placeholder cells in checkSettlement`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`)
- 来源：Round 7 Hunter #3。

---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: round7-cockpit-lossy-projection
---

# BUG-1111: buildProjection reports reliability.validation as missing on oversized/unreadable VALIDATE.md

## 症状

When the newest `VALIDATE.md` is oversized (>1MB), non-regular, or unreadable, `reliability.validation` reports `{ state: "missing" }` instead of `{ state: "unreadable" }` (contradicting `reliability.panel`).

## 根因

`packages/bizsim-pack/src/cockpit/projection.ts` (`latestValidation`, `reliability`) collapses `!picked.verdict` to `null` even when `selectLatestPevLane` recorded a read error. Boundary: truly absent PEV lanes remain `{ state: "missing" }`.

## 复现

Write `pev/a/iter-1/VALIDATE.md` (>1MB) and corrupt `panel/verdicts/bad.json`:
- `validation: { state: "missing" }` (with error logged in `errors`)
- `panel: { state: "unreadable" }`

## 本该红的检查

`round2-projection-truth.spec.ts` 未覆盖超限/不可读 `VALIDATE.md` 的 `reliability.validation.state`。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit backend projections (`studio.ts`, `cases.ts`, `projection.ts`) must surface malformed or unreadable artifact errors instead of silently folding them into empty/missing healthy states.
- 同组: BUG-1108, BUG-1110, BUG-1111

## 修好判据

- 永久回归: tests/lib/cockpit/projection-truth.spec.ts（待修时落测） :: `reports unreadable state for oversized or unreadable VALIDATE.md`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts` (`latestValidation`, `reliability`)
- 来源：Round 7 Hunter #4。

---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1100: writeBrief normalizes invalid provenance.decisions_recorded before validateBrief runs

## 症状

When `assessment/DECISION.json` contains `provenance.decisions_recorded: "NOT_AN_ARRAY"`, `validateBrief` rejects it, yet `writeBrief` silently replaces it with `["DEC-001"]` and returns `{ ok: true }`.

## 根因

`packages/bizsim-pack/src/lib/brief-render.ts` (`writeBrief`, `syncRecordedDecisions`) coerces non-array `decisions_recorded` to `[]` via `array(...)` and appends confirmed ledger IDs *before* calling `validateBrief`. Boundary: valid array `decisions_recorded` keeps syncing normally.

## 复现

- `validateBrief` direct: `["provenance.decisions_recorded: must be an array"]`
- `writeBrief`: `{"ok":true,...}`, written `decisions_recorded: ["DEC-001"]`.

## 本该红的检查

缺少 `writeBrief` 与 `validateBrief` 的 owner-pair 拒收一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: `rejects non-array decisions_recorded in writeBrief matching validateBrief`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-render.ts` (`syncRecordedDecisions`, `writeBrief`)
- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateBrief`)
- 来源：Round 7 Hunter #3。

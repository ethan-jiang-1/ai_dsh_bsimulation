---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: round7-cockpit-lossy-projection
---

# BUG-1108: studio.ts silently renders non-array basis.items and sources.sources as empty with errors: []

## 症状

When `basis/basis.json` is `{ items: "CORRUPT_STRING" }` or `basis/sources.json` is `{ sources: { bad: true } }`, `buildStudioDetail` returns empty arrays and zero counts with `errors: []`.

## 根因

`packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`, `readSources`) defaults non-array `items`/`sources` to `[]` without recording an error. Boundary: valid empty arrays `[]` stay healthy.

## 复现

Write `basis.json = {"items":"CORRUPT_STRING"}` and `sources.json = {"sources":{"bad":true}}`, call `buildStudioDetail(runDir)`:
- `{ basisCounts: { total: 0, ... }, sourcesLen: 0, errors: [] }`

## 本该红的检查

Studio 投影真值测试缺少对象内非数组字段的畸形夹具。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit backend projections (`studio.ts`, `cases.ts`, `projection.ts`) must surface malformed or unreadable artifact errors instead of silently folding them into empty/missing healthy states.
- 同组: BUG-1108, BUG-1110, BUG-1111

## 修好判据

- 永久回归: tests/lib/cockpit/studio.spec.ts（待修时落测） :: `reports errors when basis.items or sources.sources is not an array`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`, `readSources`)
- 来源：Round 7 Hunter #4。

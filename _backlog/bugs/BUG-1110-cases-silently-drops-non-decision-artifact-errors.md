---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: round7-cockpit-lossy-projection
---

# BUG-1110: readCase drops corrupt basis/basis.json and panel/verdicts/*.json errors, reporting error: null

## 症状

Residual outside Round 6 `BUG-1048` (`DECISIONS.md` and `DECISION.json`): on a run with corrupt `basis/basis.json` and `panel/verdicts/bad.json`, `/bizsim/cases` reports `error: null` while `buildProjection` reports both in `readErrors`.

## 根因

`packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`) filters `ledgerErrors` to `/^decisions\/DECISIONS\.md:/`, filters `status.readErrors` to `/^assessment\/DECISION\.json:/`, and never inspects `panel/verdicts/*.json`. Boundary: healthy runs remain `error: null`.

## 复现

Valid `basis`-phase run with corrupt `basis/basis.json` (`"{bad json"`) and `panel/verdicts/bad.json` (`"{bad"`):
- `readCases([ws])[0].runs[0].error` → `null`
- `buildProjection(runDir).readErrors` → lists both corrupt files.

## 本该红的检查

缺少 `readCases` 与 `buildProjection` 在非 decision 工件损坏时的报错一致性测试。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit backend projections (`studio.ts`, `cases.ts`, `projection.ts`) must surface malformed or unreadable artifact errors instead of silently folding them into empty/missing healthy states.
- 同组: BUG-1108, BUG-1110, BUG-1111

## 修好判据

- 永久回归: tests/lib/cockpit/cases.spec.ts（待修时落测） :: `surfaces corrupt basis.json and panel verdict errors on case rows`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`)
- 来源：Round 7 Hunter #4。

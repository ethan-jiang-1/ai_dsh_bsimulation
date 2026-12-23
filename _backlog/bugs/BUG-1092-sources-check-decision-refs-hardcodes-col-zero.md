---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1092: sources.checkDecisionRefs hardcodes row[0] for D-ID, skipping dangling SRC-* on reordered tables

## 症状

Reordering `assessment/DECISIONS.md` so `D-ID` moves from column 0 to column 1 causes `checkSources` to skip every `SRC-*` citation check — passing dangling `SRC-999` while `checkAssessment` rejects it.

## 根因

`packages/bizsim-pack/src/lib/gates/sources.ts` (`checkDecisionRefs`) resolves `evidence_refs` by header name but hardcodes `/^D-\d+$/.test((row[0] ?? "").trim())`, diverging from `packages/bizsim-pack/src/lib/gates/assessment.ts` (`registerColumn(headers, "d-id")`). Boundary: normal column order stays checked.

## 复现

Table `| Claim / Judgment | D-ID | basis_refs | evidence_refs | ... |` with row `| Fake claim | D-1 | B-1 | SRC-999 | ... |`:
- `checkSources`: `{ ok: true, errors: [] }`
- `checkAssessment`: `{ ok: false, errors: ["D-1 evidence SRC-999 is not in basis/sources.json"] }`

## 本该红的检查

缺少重排列顺序下 `checkSources` 与 `checkAssessment` 的一致性测试（同 Round 6 `BUG-971`/`975` 族）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/sources.spec.ts` :: `resolves D-ID column by header in checkDecisionRefs`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.ts` (`checkDecisionRefs`)
- `packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`)
- 来源：Round 7 Hunter #3。

---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1089: Deleting run_schema_version from state.json makes versioned gates return legacy: true bypass

## 症状

Deleting `run_schema_version` from a v12 `state.json` (while `RUN_RECORD.md` still declares `12`) passes `validateState`, yet `checkSources`, `checkAuthorize`, `checkReview`, `checkBrief`, `runGate(runDir, "sources")`, `readiness`, `checkFrame`, and `checkAssessment` silently skip versioned checks (`ok: true, legacy: true`).

## 根因

`packages/bizsim-pack/src/lib/gates/read-state.ts` (`readVersionedGateState`) checks only `!Number.isInteger(res.state.run_schema_version)` without falling back to `declaredRecordVersion(runDir)` (unlike `runSchemaVersion()` right below it!). Similarly `frame.ts`, `assessment.ts`, `brief.ts`, and `brief-readiness.ts` read `stateSchemaVersion(state)` directly (`0`) instead of `effectiveStateSchemaVersion(runDir, state)`. Boundary: genuinely unversioned legacy runs (no `RUN_RECORD.md` version either) keep legacy behavior.

## 复现

`initRun` v12 `decision_review`, delete `state.run_schema_version`, rewrite `state.json`:
- `runSchemaVersion`: `12`
- `readVersionedGateState`: `{"early":{"ok":true,"errors":[],"legacy":true}}`
- `checkSources`/`checkAuthorize`/`checkReview`/`checkBrief`: all `{ ok: true, errors: [], legacy: true }`
- `readiness`: `{"state":"legacy"}`
- `checkFrame` (empty `GOAL.md`): `{ ok: true, legacy: true }`
- `checkAssessment` (missing reviewer/digest/iteration): `{ ok: true, errors: [] }`

## 本该红的检查

缺少 owner-pair 对拍：在保留 `RUN_RECORD.md` v12 的前提下删除 `state.json.run_schema_version`，断言所有门禁与 `runSchemaVersion` 一致 fail-closed。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/gates/versioned-legacy-bypass.spec.ts（待修时落测） :: `does not bypass versioned gates when state.json drops run_schema_version`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/read-state.ts` (`readVersionedGateState` vs `runSchemaVersion`)
- `packages/bizsim-pack/src/lib/gates/frame.ts`, `assessment.ts`, `brief.ts`, `brief-readiness.ts`
- 来源：Round 7 Hunter #3（Owner-pair 差分审计）。

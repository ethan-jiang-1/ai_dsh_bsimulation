# Tasks

## 1. H2 option classification red→green

- [x] 1.1 Add the named H2 adopt option regression in `tests/hitl/round1-host-guard-boundary.spec.ts` before the fix.
- [x] 1.2 Fix `classifyAskOptionText` / `questionOffersAdopt` in `packages/bizsim-pack/src/hitl/egress.ts` so value/label adopt synonyms still call the adoption guard.

## 2. Sighting

- [x] 2.1 Real entry: H2 `ask_user_question` with adopt options whose value is `1` or label contains `(no revision needed)` was accepted (returned null) despite an unresolved adoption guard.
- [x] 2.2 Falsifier: restoring the old early return or old text regex makes the named regression red.

## Delivery Record

- 外部行为: any H2 option that offers adoption (by value, protocol_option or label, including no-revision wording) runs the existing adoption guard.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: H2 option classification bypass / prompt-choice drift
- 选层理由: `checkpointAskDecision` is the direct pre-question guard; the spec runs in-process without a model or UI round trip.
- 台阶: 2
- 实际跑了什么: `pnpm verify` 32 gates PASS; `pnpm verify:fast` 30 gates PASS; `pnpm typecheck` PASS; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; the named H2 regression passed.
- 证据坐标: `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`
- 先红检查: BUG-819's value and no-revision label options returned null before the fix; the named regression was RED in the initial 11-test run.
- 未执行的检查: `pnpm test:coverage`, `pnpm test:mutants`, the full `pnpm test` all-lanes sweep, and `pnpm test:checks` were not run (this change claims no acceptance face).

## Deviation Register

- none: single-card contract; no extra-scope changes.

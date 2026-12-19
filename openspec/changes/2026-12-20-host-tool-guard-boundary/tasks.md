# Tasks

## 1. Shell boundary red→green

- [x] 1.1 Add named shell-boundary regressions in `tests/hitl/round1-host-guard-boundary.spec.ts` for BUG-810/811/812/814/815/816/818 before fixing the implementations.
- [x] 1.2 Fix shell tokenization/normalization/target readers, `workdir`, restricted sibling egress, and runtime-smell agreement in `packages/bizsim-pack/src/lib/shell.ts`, `src/hitl/egress.ts`, `src/hitl/role-guard.ts` and `src/host/trace-log.ts`.
- [x] 1.3 Add attached `bash<<<…` spellings to the BUG-818 regression and make the tokenizer separate `<<<` from the preceding word.

## 2. Sighting

- [x] 2.1 Real entry: a Lead/worker session invokes the Host shell guard through `evaluateHostToolGuard` / `answersWriteDecision`; the original vectors were reproduced in isolated temp dirs and against real `/bin/bash`.
- [x] 2.2 Falsifier: restoring the quote/backslash normalization, removing `shellMutationOf`'s target-reader path, or reverting the scoped sibling lookup makes the matching named regression red.

## Delivery Record

- 外部行为: one shell argument model resolves every write/egress question before execution; all seven shell-boundary bypasses are denied and legal work/read commands stay green.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: host guard bypass / shell parser regression / path containment drift
- 选层理由: `tests/hitl/*.spec.ts` exercises `answersWriteDecision`, `evaluateHostToolGuard` and the real tool guard chain at the lowest in-process seam without a model turn.
- 台阶: 2
- 实际跑了什么: `pnpm verify` 32 gates PASS; `pnpm verify:fast` 30 gates PASS; `pnpm typecheck` PASS; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; `pnpm test:spec` 1560/1561 passed with one 60s timeout in `tests/contracts/cockpit-surface-parity.spec.ts` that passed 5/5 alone; `pnpm test:client:whole` had two unrelated timing failures (viewer-dock timeout and CaseDocActions style timing) that each pass alone.
- 证据坐标: `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`
- 先红检查: all seven named shell regressions were observed RED before fixes (11 new tests failed at first run; two later review additions fail/throw on the old branches).
- 未执行的检查: `pnpm test:coverage`, `pnpm test:mutants`, the full `pnpm test` all-lanes sweep, and `pnpm test:checks` were not run (this change claims no acceptance face).

## Deviation Register

- none: the seven shell bugs share one argument-model/guard-writer contract; role/H2/retry fixes are separate changes.

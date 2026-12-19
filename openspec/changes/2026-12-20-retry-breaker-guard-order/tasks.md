# Tasks

## 1. Retry-breaker guard order red→green

- [x] 1.1 Add the named retry-breaker regression (four identical denials + poison session getter) in `tests/hitl/round1-host-guard-boundary.spec.ts` before the fix.
- [x] 1.2 Move the retry breaker effect before the typed-tool and host guard effects in `packages/bizsim-pack/src/index.ts`.
- [x] 1.3 Make `sessionIdFromAgent` / `sessionIdFromSession` in `packages/bizsim-pack/src/host/retry-breaker.ts` safely treat a thrown `Error` getter as no session, preserving the fail-closed host-guard path.
- [x] 1.4 Keep the existing host role suite isolated from breaker trips (synthetic successful read in its test helper).

## 2. Sighting

- [x] 2.1 Real entry: an analyst session gets four consecutive `BIZSIM_TOOL_ROLE_DENIED` calls; before fix the fourth remains the role code, after fix it becomes `BIZSIM_RETRY_CIRCUIT_BREAKER`.
- [x] 2.2 Falsifier: moving the retry breaker effect back after host/typed guards or reverting the safe getter catches makes the named regression / existing poison assertion fail.

## Delivery Record

- 外部行为: after three same-code policy denials, the retry breaker takes precedence and denies further non-readonly calls; poison session getters are handled without escaping the guard chain.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: guard ordering / retry breaker shadowing / poison getter exception
- 选层理由: the guard chain is mounted from the real `apply()` with a minimal Cordis test context; no model loop is needed to observe `ctx.tools.guard` precedence.
- 台阶: 2
- 实际跑了什么: `pnpm verify` 32 gates PASS; `pnpm verify:fast` 30 gates PASS; `pnpm typecheck` PASS; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; the named retry regression passed.
- 证据坐标: `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`
- 先红检查: before fix, four identical denials all returned `BIZSIM_TOOL_ROLE_DENIED`; the post-fix poison probe exposed that a front retry guard without safe session reading could throw.
- 未执行的检查: `pnpm test:coverage`, `pnpm test:mutants`, the full `pnpm test` all-lanes sweep, and `pnpm test:checks` were not run (this change claims no acceptance face).

## Deviation Register

- none: single-card contract; retry ordering and its poison safety land together.

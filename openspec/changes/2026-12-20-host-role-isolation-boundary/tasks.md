# Tasks

## 1. Role isolation red→green

- [x] 1.1 Add two named role-boundary regressions in `tests/hitl/round1-host-guard-boundary.spec.ts` for BUG-813 and BUG-817 before fixes.
- [x] 1.2 Fix panelist ownership claim and the view-session allowlist in `packages/bizsim-pack/src/hitl/role-guard.ts` (with case-file existence looked up through `caseFiles`).
- [x] 1.3 Keep existing host role / typed-tool suites green (view typed-tool denial code and allowed read tools unchanged).

## 2. Sighting

- [x] 2.1 Real entry: a Panelist invokes `evaluateHostToolGuard` edit/read on another verdict; a host-marked view Lead invokes the `analyst` subagent tool. Both were reproduced in isolated runs.
- [x] 2.2 Falsifier: removing the ownership existence check or restoring the old view write/shell/present/ask branch makes the matching named regression red.

## Delivery Record

- 外部行为: worker authority starts from authenticated session identity; a panelist cannot acquire another's existing verdict and a read-only viewer can invoke only read tools.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: role boundary bypass / ownership confusion / guard regression
- 选层理由: `tests/hitl/round1-host-guard-boundary.spec.ts` exercises `evaluateHostToolGuard` directly at the pre-execution guard seam; no model turn needed.
- 台阶: 2
- 实际跑了什么: `pnpm verify` 32 gates PASS; `pnpm verify:fast` 30 gates PASS; `pnpm typecheck` PASS; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; the two named regressions passed.
- 证据坐标: `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`
- 先红检查: the BUG-813 edit/read bypass and the BUG-817 subagent delegation allowed were observed RED before the fixes (they were part of the initial 11-test failed run).
- 未执行的检查: `pnpm test:coverage`, `pnpm test:mutants`, the full `pnpm test` all-lanes sweep, and `pnpm test:checks` were not run (this change claims no acceptance face).

## Deviation Register

- none: the two cards share the single role-identity guard family; the four sibling fixes are separate change files.

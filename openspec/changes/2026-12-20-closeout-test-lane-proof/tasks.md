# Tasks

## 1. Closeout evidence red→green

- [x] 1.1 Add the negative/positive cases in `tests/checks/openspec/archive-change.test.ts` for shipped-code impact missing `test:spec`/`test:e2e`, both lane names, combined commands, and docs-only exemption.
- [x] 1.2 Add `pnpm verify:closeout` and `closeoutLaneEvidenceErrors` in `checks/gates/openspec.ts`; wire it into `checkChangeShape`.
- [x] 1.3 Update `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, and the tasks template to distinguish verify from the test lanes.
- [x] 1.4 Review hardening: classify declared paths with `extractDeclaredPaths` (bare directories work, prose in parentheses does not); reject negated lane claims and `未执行的检查` contradictions; add a `checkChangeShape` wiring case, not only helper unit assertions.

## 2. Sighting

- [x] 2.1 Real entry: an author finishes `pnpm verify` and tries to archive a shipped-code change; the gate must point at the missing `test:spec`/`test:e2e` claim.
- [x] 2.2 Falsifier: removing `closeoutLaneEvidenceErrors` from `checkChangeShape` / its tests makes the negative case green; restoring it turns the gate red again.

## Delivery Record

- 外部行为: `pnpm verify:closeout` runs verify + both full lanes; a completed shipped-code change cannot close with only `verify` evidence in `实际跑了什么`; docs/tools-only changes remain exempt.
- 影响面: `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`, `package.json`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/README.md`, `tests/contracts/owner-pair-parity.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: closeout guard false negative / docs and task-template drift / package-script command surface
- 选层理由: the check runs in `checkChangeShape` (the exact lane that already rejects malformed Delivery Records), and the package script is exercised as the real entry; no live model or browser is involved.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/openspec/archive-change.test.ts tests/checks/verify/verify-entry.test.ts` = 23 tests passed; `pnpm test:checks` = 104 files / 860 tests passed; `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm verify:closeout` PASS (verify 32 gates + test:spec 155 files / 1582 tests + test:e2e 65 files / 610 tests).
- 证据坐标: `tests/checks/openspec/archive-change.test.ts`, `checks/gates/openspec.ts`, `package.json`
- 先红检查: the new test's negative fixture (`impact packages/bizsim-pack/src`, `实际跑了什么 = pnpm verify`) requires the `omits test:spec/test:e2e` error; positive fixtures for both lanes, `pnpm test`, `verify:closeout` and test-only impact require no error.
- 未执行的检查: `pnpm test:mutants`, `pnpm verify:ci` (not required for this checks/docs/tooling change; spec/e2e were run by `pnpm verify:closeout`).

## Deviation Register

- none: the closeout rule is intentionally text-level and exempts docs/tools-only changes; it does not add a run ledger.

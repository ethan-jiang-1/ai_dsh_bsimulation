# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/lib/gates/gates.spec.ts` (unanimous `strong_oppose`, merged `oppose`+`strong_oppose`, and the no-strong boundary cases).
- [x] 1.2 Move the H1 obligation ahead of the bucket-shape branch in `src/lib/gates/panel.ts` and remove the duplicated tail check.
- [x] 1.3 State an H1 route in the BUG-463 unanimity fixture (the spec always required one) and record the decision in `design.md`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate panel` over a real case; the two missing-option shapes fail naming the H1 option, and the no-strong shapes pass.
- [x] 2.2 Falsifier: the reverse patch restores the early return; the named regression must go red.

## Delivery Record

- 外部行为: any panel with a `strong_oppose` verdict must surface an H1 option (more evidence, rerun, or conditional progression) even when every seat agrees; panels without a blocking verdict are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/gates/panel.ts`, `tests/lib/gates/gates.spec.ts`; window also names the neighbouring changes' files: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/cli/commands.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/adoption-guard.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (a short-circuit that skips a gate obligation)
- 选层理由: the rule is the chairman check the gate calls, so the regression drives `runGate('panel')` over real `PANEL.md`/verdict files; a unit test on the bucket helper would not see the obligation.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates tests/contracts` (58 files, 477 tests); `pnpm verify:fast`.
- 证据坐标: `tests/lib/gates/gates.spec.ts` (`checkPanel rejects unanimous strong_oppose ...`)
- 先红检查: the unanimous `strong_oppose` panel passed the gate (`AssertionError` on `ok === false`) before the fix; the same command passes after; `pnpm backlog:prove-red BUG-738` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- fixture: the BUG-463 unanimity test asserted a `strong_oppose` panel could pass with no H1 option; the spec requires one, so the fixture now states "rerun after a pricing revision" and keeps its bucketing assertion.

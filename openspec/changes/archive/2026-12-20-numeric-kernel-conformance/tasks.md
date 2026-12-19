# Tasks

## 1. Numeric kernel red→green

- [x] 1.1 Add the named Round 1 regression in `tests/lib/method/round1-numeric-truth.spec.ts` covering cashflow overflow, comma/hex parsing parity, and the four unit bypasses.
- [x] 1.2 Make `roundCashflow2` reject non-finite results; move the strict decimal parser to `shared/what-if.ts` and use it from `computeWhatIfMetric`; tighten currency/scale/lifetime unit validation and preserve valid aliases.
- [x] 1.3 Keep existing calc, multi-period-cashflow, simulation-methods, and what-if suites green.

## 2. Sighting

- [x] 2.1 Real entry: a user/model runs `bsim calc` or the What-If lab with the Round 1 boundary inputs; the shared kernel now rejects or computes finitely and equivalently.
- [x] 2.2 Falsifier: restore any one old overflow/parser/unit branch; the named regression turns red.

## Delivery Record

- 外部行为: overflowing cashflow refuses with a named finite-number error; comma input computes the same on host and client; hex/binary/octal are rejected both sides; foreign/unknown/scaled/period-mismatched units fail with structured errors while valid units keep working.
- 影响面: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/review.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/cli/archive.e2e.ts`, `tests/cli/commands-errors.e2e.ts`, `tests/cli/setup-data.e2e.ts`, `tests/lib/README.md`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/round1-cli-deployment-trace.e2e.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: numeric overflow / host-client parsing parity / unit validation / browser-host shared import
- 选层理由: the lowest shared seam is the pure formula/cashflow evaluator; no model loop or UI render is needed. The what-if contract test covers the browser import path in-process.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/method/round1-numeric-truth.spec.ts tests/lib/method/calc.spec.ts tests/lib/method/multi-period-cashflow.spec.ts tests/lib/method/simulation-methods.spec.ts tests/contracts/cockpit-charts-whatif.spec.ts` = 5 files 37 tests passed; `pnpm typecheck` and `pnpm lint` PASS; `pnpm build:pack` rebuilt; `pnpm verify` PASS (32 gates, 1 archive-capacity warning); `pnpm test:spec` 155 files 1582 tests passed; `pnpm test:e2e` 65 files 610 tests passed.
- 证据坐标: `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/method/calc.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`
- 先红检查: Round 1 C8 probe R1-42 saw `cfMin=0 cfCum=NaN comma=10000/null hex=THREW/160 units=[null,null,null,null]`; before the fixes the new six-fact assertion fails.
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- none: no deviation from the card contract; the month alias recognition is part of existing valid unit acceptance.

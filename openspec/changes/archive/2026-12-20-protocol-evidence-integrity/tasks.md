# Tasks

## 1. Protocol evidence red→green

- [x] 1.1 Add six named Round 1 regressions in `tests/lib/run/round1-protocol-evidence.spec.ts` for stale receive/seq, research revocation, conditional_go guards, compass/question and quick candidates, source/digest/settings/retry, and v4 PEV arguments.
- [x] 1.2 Fix publish/rereun receipt invalidation and integer seq; latest research approval and blocked/superseded state; brief/final adoption guards; compass question scope and pending facts; source pipe and v2 header lookup; settings partial update and singular-candidate retry cap; v4 PEV JSON-string arguments.
- [x] 1.3 Keep existing publish, research, run-settings, navigation, adoption, brief, and gates suites green.

## 2. Sighting

- [x] 2.1 Real entry: the six Round 1 C7 entry points (publish after rerun, research record after reject/block, writeBrief→checkBrief→checkFinal after H2, CURRENT.md after review_route, research accept after source-column reorder, PEV gate after v4 write/bash calls).
- [x] 2.2 Falsifier: restoring any one corresponding branch turns the matching named regression red.

## Delivery Record

- 外部行为: stale rerun evidence cannot publish; later research rejection/block wins over earlier approval; pending critical guards are enforced by brief writer and brief/final gates; compass ignores Question control-looking text and sees pending route facts; source pipe/reordered columns do not drift digest; partial settings and singular retry cap hold; v4 string tool arguments count for PEV.
- 影响面: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/review.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/cli/archive.e2e.ts`, `tests/cli/commands-errors.e2e.ts`, `tests/cli/setup-data.e2e.ts`, `tests/lib/README.md`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/round1-cli-deployment-trace.e2e.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: stale publication evidence / approval authority / critical guard bypass / compass and review-route drift / digest-layout identity / retry cap / PEV anti-tamper input shape
- 选层理由: each bug is observed at the existing in-process protocol seam (publish, research approval, writeBrief/check gates, deriveCompass, digest, settings, runGate) without a model loop; the HTML/render layer is not needed for the state decision.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round1-protocol-evidence.spec.ts tests/lib/delivery/publish.spec.ts tests/lib/method/research.e2e.ts tests/lib/run/run-settings.spec.ts tests/lib/run/navigation.e2e.ts tests/lib/run/decision-idempotency.spec.ts tests/lib/run/adoption-guard.spec.ts tests/lib/run/run.spec.ts tests/lib/gates/brief.e2e.ts tests/lib/gates/artifact-gates.spec.ts tests/lib/gates/gates.spec.ts` = 10 files 234 tests passed; `pnpm typecheck` and `pnpm lint` PASS; `pnpm build:pack` rebuilt; `pnpm verify` PASS (32 gates, 1 archive-capacity warning); `pnpm test:spec` 155 files 1582 tests passed; `pnpm test:e2e` 65 files 610 tests passed.
- 证据坐标: `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/delivery/publish.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/run-settings.spec.ts`, `tests/lib/run/navigation.e2e.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/gates.spec.ts`
- 先红检查: Round 1 C7 track 4 R1-31..36 showed stale publish accepted (before the fixed publish path threw), research approved after reject/block, brief/final/guard green, question line leaks and compass stale, digest/setting/retry bypasses, and v4 PEV argument tamper blind.
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- Round 1's `{ locale: null }` sub-claim on BUG-843 was not implemented: the existing `cockpit/projection` contract says preserve locale, and `tests/lib/run/run-settings.spec.ts` asserts a null/invalid locale keeps the recorded locale. The rest of BUG-843 (pipe, reordered columns, partial pace text, singular retry) is fixed and tested; the card notes this limitation.

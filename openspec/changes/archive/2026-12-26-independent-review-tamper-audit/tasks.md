# Tasks

## 1. Shared Tamper Audit & v14 Review Provenance

- [x] 1.1 Write RED tests in `tests/lib/gates/review-tamper-audit-v14.spec.ts` (registered in `tests/lib/README.md`) covering shared `tamper-audit` (`VALIDATE.md` + BUG-586 read exemption + `panel/verdicts/*.json` Lead/single-seat ghostwriting + `cd`/prefix/unspaced loops), v14+ PEV anchor evidence (including CJK/`%`) & 3-state `validator_provenance`, v14+ `checkTrace` panelist independence + human receipt reconciliation + `session_verified`, `publishRun` readable-log enforcement vs `R-021` offline receipt-only exemption, and `projection.has_deterministic_calc` (both `model.json` and `timeseries.json`).
- [x] 1.2 Create `src/lib/tamper-audit.ts` (registered in `src/README.md`); update `gates/read-state.ts`, `gates/pev.ts`, `gates/trace.ts`, `check.ts`, `publish.ts`, and `cockpit/projection.ts` (plus optional field on `src/shared/contracts.ts`); migrate stub v14 PEV/trace test fixtures and add `spec-trace.md` proof row for Change 1/2's human ask receipt requirement.

## 2. Verification & Independent Audit

- [x] 2.1 Real entry: `bsim check --gate pev|trace`, `bsim publish`, and `buildProjection`.
- [x] 2.2 Falsifier: fluff `"已检查通过"` fails v14 `checkPev`, single-seat/Lead verdict write fails v14 `checkTrace`, readable-log unverified v14 `publishRun` fails while unset-`DSH_HOME` receipt-only `publishRun` passes.
- [x] 2.3 Run 1s preflight (`oxlint` + `openspec:check`), `pnpm build:pack`, parallel `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm probe:eval -- --self-check`, targeted re-runs, and `pnpm verify --strict-warnings` (32/32 PASS).
- [x] 2.4 Spawn independent read-only `research` subagent audit (`subagent:546f072a-722d-413e-b485-c6273f90d143` `VERDICT: APPROVED` after fixing `shellLoopTargets` `cd`/prefix/unspaced loops, `PEV_ANCHOR_RE` CJK/`%` units, and `ProjectionData.has_deterministic_calc`; Issue `03` `--close` waits for Checkpoint 2 `review: user`).

## Delivery Record

- 外部行为: Extracted shared `tamper-audit.ts` (covering `VALIDATE.md` and `panel/verdicts/*.json` incl. `workdir`/`cd`/loop/unspaced redirects); enforced v14+ anchored non-fluff PEV `Hook results.evidence` (incl. CJK/`%`) and 3-state `validator_provenance` (`unverified_no_home | unverified_no_session | session_verified`); enforced v14+ `checkTrace` independent `panelist` count `>= max(3, verdicts)`, zero Lead/single-seat ghostwriting, human receipt reconciliation, and passing `session_verified` PEV; enforced readable-log `session_verified` in `publishRun` while preserving `R-021` offline receipt-only publish; exposed `has_deterministic_calc` on `RunProjection` and `ProjectionData`.
- 影响面: `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/tamper-audit.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `tests/contracts/presets.spec.ts`, `tests/helpers/bundle/panel.ts`, `tests/lib/README.md`, `tests/lib/evidence/trace.spec.ts`, `tests/lib/gates/comparison-round.e2e.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: gate / evidence / publish / tamper-audit / projection
- 选层理由: `review-tamper-audit-v14.spec.ts` tests real `checkPev`, `checkTrace`, `publishRun`, and `buildProjection` seams directly with synthetic DSH v4 logs.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm probe:eval -- --self-check` (PASS); `pnpm test:spec` (187/189, 1899/1901 + fixed `spec-trace.spec.ts` & `state-sequence-invariants.spec.ts` re-run PASS); `pnpm test:e2e` (73/74, 681/684 + fixed `comparison-round.e2e.ts` re-run PASS); `pnpm test:checks` (117/119, 1019/1021 + `ts-structural-guards.test.ts` & `fresh-start.test.ts` re-run 19/19 PASS); `npx vitest run` targeted 8 suites (114/114 PASS); `pnpm verify --strict-warnings` (32/32 PASS).
- 证据坐标: `runtime/logs/test-spec-v14-audit.log`, `runtime/logs/test-e2e-v14-audit.log`, `runtime/logs/test-checks-v14.log`, `runtime/logs/eval-v14.log`, `runtime/reports/verify/2026-12-26T09-35-19-696Z.json`, `subagent:546f072a-722d-413e-b485-c6273f90d143`.
- 先红检查: `review-tamper-audit-v14.spec.ts`, `trace.spec.ts`, `comparison-round.e2e.ts`, and `state-sequence-invariants.spec.ts` caught stub evidence, `workdir`/`cd`/unspaced loop gaps, CJK/`%` anchor regex, and single-seat panelist count before passing.
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:page:dsh` (no client UI behavior edits in this slice; Issue `06` covers UI); live LLM turns.
- 删除项: removes duplicated inline shell/write tamper parsing from `packages/bizsim-pack/src/lib/gates/pev.ts` in favor of shared `packages/bizsim-pack/src/lib/tamper-audit.ts`.

## Deviation Register

- none: scoped directly to Change 2/2 of Issue `03`.

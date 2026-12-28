# Tasks

## 1. RED tests

- [x] 1.1 Extend `tests/lib/run/schema-corpus.spec.ts` covering full `v11` corpus green (`checkBrief`, `checkSources`, `buildProjection`), `v14` pre-H2 + `revise`/`reject` unblocked vs `adopt`/post-adopt tamper blocked, `checkPanel` corrupt `state.json`, `checkFinal` `decision-brief/2`, and `v12` `conditional_refs` exemption; run Vitest and record RED output

## 2. Implementation

- [x] 2.1 Add `hasActiveAdoptDisposition` and `schemaVersion`-gated `formula_ref` (`v12+`) in `brief-core.ts`; thread `schemaVersion` in `brief-readiness.ts`, `brief-render.ts`, and `pack.ts`; scope `adoptionGuardsRejection` in `brief-render.ts`, `gates/brief.ts`, and `gates/final.ts`
- [x] 2.2 Gate byte-exact brief-region body matching to `RUN_SCHEMA_VERSION` in `gates/brief.ts` and `gates/final.ts` (keeping markers, `brief_digest`, and placeholder checks on `v9+`); enforce `brief.schema === BRIEF_SCHEMA` in `gates/final.ts`
- [x] 2.3 Fail closed on corrupt / `> RUN_SCHEMA_VERSION` `state.json` in `gates/panel.ts`; gate `COVERAGE_ROUTES` dated `revisit:` to `v12+` in `gates/sources.ts`; gate `scenarios[].conditional_refs` equality to `v13+` in `methods/what-if.ts`

## 3. Sighting & Verification

- [x] 3.1 Run targeted Vitest suites, falsifier (temporarily remove `hasActiveAdoptDisposition` guard in `gates/brief.ts` and confirm `schema-corpus.spec.ts` fails), `pnpm typecheck`, `pnpm openspec:check`, `pnpm build:pack`, and `pnpm verify:closeout`
- [x] 3.2 Real entry: run read-only empirical audit on all 6 `runtime/default-bsim-workspace/runs/` `v11` cases verifying `basisDigest === state.basis_digest`, `checkBrief`, and `checkSources`

## Delivery Record

- 外部行为: Scopes `adoptionGuardsRejection` in `writeBrief`/`checkBrief`/`checkFinal` strictly to active H2 `adopt` dispositions (resolving the `v13`/`v14` deferred-CRITICAL deadlock while keeping `decide --option adopt` and post-adopt tampering blocked); version-gates `formula_ref` closed-registry validation (`v12+`), dated `revisit: YYYY-MM-DD` coverage routes (`v12+`), `what-if` `scenarios[].conditional_refs` parity (`v13+`), and byte-exact brief-region body matching (`RUN_SCHEMA_VERSION`, keeping markers, `brief_digest`, and placeholder checks on `v9+`); fails closed on corrupt/`>CURRENT` `state.json` in `checkPanel` and rejects non-`decision-brief/1` in `checkFinal`.
- 影响面: `_backlog/issues/2026-12-28-schema-compat-protocol-and-gate-boundaries.md`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `tests/lib/run/schema-corpus.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / gate
- 选层理由: in-process Vitest corpus and gate suites directly exercise every version branch and adoption-guard state without browser or model calls
- 台阶: 1
- 实际跑了什么: `pnpm exec vitest run` (16 targeted suites: 15/16 PASS then `schema-corpus.spec.ts` 9/9 PASS), falsifier on `gates/brief.ts` (`FALSIFIER_EXIT=1`, 2/9 failed), `pnpm build:pack` (`PASS`), `pnpm typecheck` (`PASS`), `pnpm openspec:check` (`PASS`), `pnpm verify:closeout` (`exit 0`: `verify --strict-warnings` 32/32 PASS `runtime/reports/verify/2026-12-28T02-23-34-241Z.json` + `test:spec` + `test:e2e` + `test:checks` + `test:client:whole` + `test:page`), and read-only empirical audit on all 6 `runtime/default-bsim-workspace/runs/` `v11` cases
- 证据坐标: `tests/lib/run/schema-corpus.spec.ts` (all 9 tests), `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`; 6-case read-only `v11` audit (`digestMatch` 6/6, `basisOk` 6/6, `sourcesOk` 6/6, `projReadiness` 6/6 `ready_with_gaps`, `briefOk` 5/6, zero `projErrors` 4/6)
- 先红检查: `pnpm exec vitest run tests/lib/run/schema-corpus.spec.ts` failed 4/9 before edits (`v11` `formula_ref` + `critical guard unsatisfied`; `v14` pre-H2 `critical guard unsatisfied`; `v12` `conditional_refs do not match computed values`; `checkPanel` returned `true`); falsifier removing `hasActiveAdoptDisposition` in `gates/brief.ts` failed 2/9 (`FALSIFIER_EXIT=1`)
- 未执行的检查: full `pnpm test` release sweep and live browser E2E (`test:page:dsh`) — verify:closeout covers the routed verification suites for this deterministic gate change
- 删除项: removed the redundant unconditional `adoptionGuardsRejection` calls outside H2 `adopt` in `brief-render.ts`, `gates/brief.ts`, and `gates/final.ts`, and the silent `catch { runId = null }` swallow in `gates/panel.ts`; retired `v7–v10` gate branches remain until the `T-028` window-lift change after Waves 1–4 stabilize

## Deviation Register

- none: all tasks matched the plan; two remaining historical data findings in the 6 local `v11` cases (`case-community-coffee-rollout` missing `DEC-006..008` in `decisions_recorded` + G12 `human/FEEDBACK.md` delimiter row, `case-coffee-pilot-c2c3` G12 `human/FEEDBACK.md`, and `case-mindsleap-5m` dangling `pev/a/iter-4/DISPOSITION.md` citation) are genuine historical artifact defects outside Wave 1 gate scoping.

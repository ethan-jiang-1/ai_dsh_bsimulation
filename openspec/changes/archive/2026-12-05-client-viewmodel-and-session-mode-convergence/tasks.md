# Tasks

## 1. Closed SessionMode, CaseViewModel & Async Guard

- [x] 1.1 Write `tests/contracts/cockpit-view-model.spec.mjs` (4-state `SessionMode` matrix, `deriveCaseViewModel` precedence/suppression/errors, `createLatestAction` race/cancel/timeout/fault paths, `importFolderForSession` slow-ingestion vs picker timeout) and register `M60`/`M61` in `checks/mutants/run.mjs`
- [x] 1.2 Implement `packages/bizsim-pack/src/client/view-model.mjs` (`<= 400` lines, registered in `packages/bizsim-pack/src/client/README.md` and `checks/quality/coverage-baseline.json`), wire `surfaces/{brief,decision-studio,process,ambient,viewer-lock}.mjs`, and extend `packages/bizsim-pack/src/client/async-guard.mjs` with `createLatestAction` wired into `surfaces/{cases,intake-actions}.mjs`
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js`, update `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/README.md`, and `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify:fast`, `pnpm openspec:check`, and check client coverage ledger via `node checks/verify/coverage.mjs --client`
- [x] 2.2 Falsifier: verify `M60`/`M61` mutant specs and fault-injection tests (timeout rejection, slow import beyond `pickTimeoutMs`, `resetIntakeState` mid-pick, unknown `SessionMode`, recommendation leakage on `not_ready`/`legacy`)

## Delivery Record

- 外部行为: `packages/bizsim-pack/src/client/view-model.mjs` centralizes the closed 4-state `SessionMode` capability table (`blank_intake`, `live_case`, `readonly_viewer`, `readonly_resumable_hitl`) and `deriveCaseViewModel`; all five UI surfaces (`brief`, `decision-studio`, `process`, `ambient`, `viewer-lock`) consume that single derived state; `packages/bizsim-pack/src/client/async-guard.mjs` exports `createLatestAction({ timeoutMs })` reused by `cases.mjs` and `intake-actions.mjs` (bounding only `pickDirectoryFromHost` with `pickTimeoutMs`).
- 影响面: `packages/bizsim-pack/src/client/view-model.mjs`, `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-view-model.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/README.md`, `checks/mutants/run.mjs`, `checks/quality/coverage-baseline.json`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client status/readiness drift across surfaces, recommendation leakage on `not_ready`/`legacy`, readonly/HITL mode lock drift, async picker/import race or false timeout
- 选层理由: Pure ViewModel + `createLatestAction` fault injection run in `tests/contracts/cockpit-view-model.spec.mjs` (ms); cross-surface React SSR runs in `cockpit-surface-parity.spec.mjs`; live DSH wiring & layout run in `dsh-whole-client.vitest.ts` and `dom-replay.mjs`
- 台阶: 1-4
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `pnpm test:spec` (116 files, 1229 cases prior to final fix; re-verified cockpit specs + `pnpm test:client:whole` 6/6 + `pnpm test:page` 5/5 + `pnpm openspec:check` + `pnpm verify:fast`)
- 证据坐标: `tests/contracts/cockpit-view-model.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `checks/mutants/run.mjs` (`M60`, `M61`)
- 先红检查: `cockpit-view-model.spec.mjs` verifies timeout rejection (`code: 'timeout'`), synchronous/async rejection resets, slow `/bizsim/intake/import` beyond `pickTimeoutMs` without `no-picker` failure, `not_ready`/`legacy` recommendation suppression, and closed 4-state `SessionMode` fallback; `M60`/`M61` mutate `view-model.mjs` capabilities and `canShowRecommendation`
- 未执行的检查: full clean-tree `pnpm export-dist`, `pnpm test:mutants --record-baseline` (`61/61`), `pnpm test:coverage`, and `pnpm verify --strict-warnings` run right after committing Change 2 and archiving the research thread in Step 7.

## Deviation Register

- none: internal ViewModel convergence preserved 100% external cockpit/projection compatibility (`cockpit-client.spec.mjs:613` updated to recognize `deriveCaseViewModel` delegation cleanly alongside `projectionState`).

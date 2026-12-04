# Tasks

## 1. Fix cockpit settings partial updates, What-If bounds/resets, sorting, parsing, phase summaries, and projection guards

- [x] 1.1 Write failing regression tests covering `BUG-481`, `BUG-482`, `BUG-483`, `BUG-484`, `BUG-485`, `BUG-515`, and `BUG-516` across `tests/lib/run/run-settings.spec.mjs`, `tests/contracts/cockpit-{settings-client,charts-whatif,client,studio}.spec.mjs`, and `tests/lib/cockpit/cockpit-process.spec.mjs`
- [x] 1.2 Implement fixes in `run-settings.mjs`, `enhancements.mjs`, `surfaces/settings.mjs`, `what-if-calc.mjs`, `surfaces/charts.mjs`, `cases.mjs`, `cockpit/process.mjs`, `surfaces/brief.mjs`, and `surfaces/decision-studio.mjs`
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js`, update `checks/test/suite-census.json`, and run targeted suites, `pnpm test:client:whole`, `pnpm typecheck`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `/pace` slash command and composer `SettingsEntry`, `WhatIfLab`, `SensitivityTornado`, `Cases` switcher, `Process` summary, and `Brief`/`DecisionView` (`dsh-whole-client.vitest.ts` + runtime projection/settings routes)
- [x] 2.2 Falsifier: applying any card's reverse diff (`pnpm backlog:prove-red`) breaks its named regression test (`RED -> GREEN` verified for all 7 cards)

## Delivery Record

- 外部行为: Unhydrated pace changes keep saved `evidence`/`output` settings; `WhatIfLab` drops domain-violating KPIs, handles `1e-13` inputs, and resets overrides on case switch; `groupCases` puts null/undefined `updatedAt` last; `SensitivityTornado` renders Chinese/rate effect bars; `Process` reports pending for blocked/current intermediate phases; `Brief`/`DecisionView` fall back cleanly when `readiness` is omitted.
- 影响面: `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `tests/lib/run/run-settings.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state merge overwrite / floating-point & domain validation / string comparator / regex parser / phase state machine / React hook stale state / null projection dereference
- 选层理由: Unit and contract suites test `writeRunSettings`, `buildProcessDetail`, `extractWhatIfDrivers`, `parseEffect`, `groupCases`, and mounted client components directly while `test:client:whole` validates real DSH client registration.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, targeted Batch B suites + `defensive-coverage.spec.mjs`, `cockpit-settings-client.spec.mjs` (`28/28`), `pnpm test:client:whole`, `pnpm typecheck`, `pnpm verify:fast`
- 证据坐标: `tests/lib/run/run-settings.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- 先红检查: Observed failures on unfixed code for all 7 cases (`BUG-481`..`485`, `515`, `516`) before edits; verified via `pnpm backlog:prove-red`
- 未执行的检查: `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to final batch settlement

## Deviation Register

- none: scoped to Batch B cockpit settings/what-if/surface cluster (`BUG-481..485, 515, 516`)

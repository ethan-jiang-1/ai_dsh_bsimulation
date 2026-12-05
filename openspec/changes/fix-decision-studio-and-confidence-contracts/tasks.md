# Tasks

## 1. Decision Studio, What-If, Process, & Panel Confidence Contracts

- [x] 1.1 Add RED regression tests in `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, and `tests/lib/gates/gates.spec.mjs` covering `BUG-559`, `BUG-560`, `BUG-564`, `BUG-565`, `BUG-569`, and `BUG-572`.
- [x] 1.2 Implement fixes in `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, update `tests/helpers/bundle/panel.mjs` fixture to `1..5`, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Update `checks/test/suite-census.json`, run all affected suites + `pnpm test:bilingual` + `pnpm test:client:whole` + `pnpm verify:fast` + `pnpm openspec:check`, prove RED->GREEN via `pnpm backlog:prove-red` x6, and obtain independent `invoke_subagent` review (`seam: gate`).

## 2. Sighting

- [x] 2.1 Real entry: Mounted 66-plugin DSH Whole-Client (`pnpm test:client:whole` 3/3), `buildStudioDetail` / `ProcessTab` / `DecisionView` / `Brief` contract harnesses, and `checkPanel` rubric gate
- [x] 2.2 Falsifier: Permanent tests in `cockpit-charts-whatif.spec.mjs`, `cockpit-documents.spec.mjs`, `cockpit-studio.spec.mjs`, and `gates.spec.mjs` fail red before fix and pass after `pnpm build:client`

## Delivery Record

- 外部行为: Decision Studio Sensitivity Tornado removes the fixed `x1=168` threshold line, normalizes bars within unit groups, deduplicates trailing units, and renders boolean `not_computed: true` reasons cleanly; Process Tab surfaces `detail.loading` Skeleton and `detail.error` before `not_ready`; What-If & Studio reject unit mismatches without rescaling (`R-033`), drop negative `rule.min` baselines, and step `margin = 0` by `0.05`; Brief & Studio merge `p.ask.recorded` to render `view.recorded`; `DecisionView` visibly renders `studioView.error` and `studio.errors`; `checkPanel` strictly enforces `1..5` verdict confidence while historical `0..1` fractions format as percentages.
- 影响面: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/helpers/bundle/panel.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate validation (`confidence 1..5`), unit validation (`R-033`), Studio/Process state & error rendering, and recorded HITL badge
- 选层理由: `gates.spec.mjs` exercises `checkPanel` directly; `cockpit-charts-whatif`, `cockpit-documents`, `cockpit-studio` test `what-if-calc`, `SensitivityTornado`, `ProcessTab`, `DecisionView`, and `Brief` directly (`R-046`).
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-charts-whatif.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-studio.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/gates/gates.spec.mjs tests/lib/gates/brief.e2e.mjs tests/contracts/defensive-coverage.spec.mjs tests/contracts/client-modules.spec.mjs` (216/216 PASS), `pnpm test:bilingual`, `pnpm test:client:whole` (3/3 PASS), `pnpm test:census`, `pnpm verify:fast`, `pnpm openspec:check`
- 证据坐标: `tests/lib/gates/gates.spec.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- 先红检查: Observed all 7 new tests (`BUG-559`, `BUG-560`, `BUG-564` x2, `BUG-565`, `BUG-569`, `BUG-572`) fail before implementation edits; verified GREEN after implementation and `pnpm build:client`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:page`, `pnpm test:mutants` (deferred to final 26-bug settlement)

## Deviation Register

- none

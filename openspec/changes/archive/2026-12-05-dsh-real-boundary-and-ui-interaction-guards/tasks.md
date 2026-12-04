# Tasks

## 1. Real DSH client/host boundary contract spec

- [x] 1.1 Wrote `tests/contracts/dsh-client-contracts.spec.mjs` validating `dshIcon` / `PRIMITIVES` exports, DSH client service method names & required arities (`layout`, `inputActions`, `sidebarRight`, `sidebarRightTabs`, `commandUi`, `shortcuts`, `uiWorkspace` across `ctx`/`props`/`scope` receivers), and host `Config` schema shapes against real `vendor/dsh` sources, including negative cases (nonexistent icon, `layout.openMainPanel`, 1-arg `props.inputActions.insertText`, `props.sidebarRight.nonexistentPanel`, invalid `Config`). Also removed the dead nonexistent `dshIcon('IconCompassOutlineRegular')` call caught red-handed in `packages/bizsim-pack/src/client/enhancements.mjs` and rebuilt `packages/bizsim-pack/client/client.js`.

## 2. Whole-client interactive journeys & pre-push wiring

- [x] 2.1 Expanded `tests/contracts/dsh-whole-client.vitest.ts` to exercise `/bizsim cases` -> `Cases` (`layout.selectPanel(CASES_ID)`), `/pace` pre-hydration protection, `QuickstartDock` real click (`View sample brief` -> `Cases`) + dismiss, `ImportFolderEntry` real button click wired to real DSH `SessionInputShell` (`InputFacade`) + real `RemoteMock` (`directoryPicker/pick`), `ExpertToolCard` 4-role real `ui-primitives` SVG icons & `runPath` artifact open, and `WhatIfLab` cross-`runPath` reset + missing-`readiness` degradation.
- [x] 2.2 Added `pnpm test:client:whole` to `tools/dev/hooks/pre-push`.

## 3. 390px narrow composer geometry guard & testing docs

- [x] 3.1 Added `evaluateComposerGeometry` and interactive `composerNarrow390Replay` (mounting the shipped `CLIENT_SOURCE` bundle in real Chrome at 390px, live-clicking `.bsim-pace-toggle`, verifying zero overflow, pairwise zero button overlap, non-collapsed cards, and open `.bsim-pace-menu` within 390px viewport) to `probes/e2e/dom-replay.mjs` and added `tests/checks/e2e/dom-replay-geometry.test.mjs` known-bad negative tests (4/4).
- [x] 3.2 Updated `docs/engineering/testing.md`, `tests/contracts/README.md`, `tests/checks/README.md`, and `checks/test/suite-census.json`.

## 4. Sighting

- [x] 4.1 Real entry: ran `pnpm test:client:whole` (2/2 pass in 4.9s), `pnpm test:page` (single Chrome spawn including interactive `composerNarrow390` `geometryClean: true` + `menuMeasured: true` in 1.3s), `tests/contracts/dsh-client-contracts.spec.mjs` (3/3 pass in 61ms), `tests/checks/e2e/dom-replay-geometry.test.mjs` (4/4 pass), and `pnpm verify:fast`.
- [x] 4.2 Falsifier: first run of `dsh-client-contracts.spec.mjs` caught live dead icon `IconCompassOutlineRegular` in `enhancements.mjs` (red -> green after removal); negative controls prove red on `IconAlertCircleOutlineRegular`, `layout.openMainPanel`, 1-arg `inputActions.insertText`, invalid `Config`, and BUG-433/434 overlapping/clipping 390px geometry.

## Delivery Record

- 外部行为: Added real `vendor/dsh` client/host AST boundary contract checks (fixing live dead icon `IconCompassOutlineRegular` in `enhancements.mjs` under `x-conforms-to`), expanded 66-plugin `dsh-whole-client.vitest.ts` to cover core interactive UI/UX journeys and wired it into `tools/dev/hooks/pre-push`, added `composerNarrow390` real-Chrome geometry guard + policy tests, and updated `docs/engineering/testing.md`.
- 影响面: `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `tools/dev/hooks/pre-push`, `docs/engineering/testing.md`, `tests/contracts/README.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test, controlled observation
- 失败类: DSH host/client API & icon drift, interactive UI state/hydration/cross-case regressions, 390px composer layout overlap/clipping
- 选层理由: Pure unit specs with hand-rolled fake `ctx` stubs are blind to real `vendor/dsh` exports and multi-plugin runtime wiring; AST validation against real `vendor/dsh`, 66-plugin `TestClient.start`, and single-Chrome 390px `dom-replay.mjs` are the lowest seams that catch each failure class deterministically.
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `pnpm test:client:whole`, `pnpm test:page`, `node --import ./checks/test/preload.mjs --test tests/contracts/dsh-client-contracts.spec.mjs tests/checks/e2e/dom-replay-geometry.test.mjs tests/contracts/doc-structure.spec.mjs tests/contracts/checks-layout.spec.mjs tests/contracts/client-modules.spec.mjs`, `pnpm verify:fast`, `pnpm openspec:check`.
- 证据坐标: `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `runtime/e2e/dom/report.json`
- 先红检查: Initial run of `tests/contracts/dsh-client-contracts.spec.mjs` failed red on live `enhancements.mjs` nonexistent `IconCompassOutlineRegular`; after removing dead icon call and rebuilding `client.js`, all 3 contract tests + negative self-tests pass; `dom-replay-geometry.test.mjs` proves red on BUG-433/434 geometry fixtures.
- 未执行的检查: Full `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` run in final settlement after all 3 issues land.

## Deviation Register

- Fixed dead nonexistent `dshIcon('IconCompassOutlineRegular')` call discovered live in `packages/bizsim-pack/src/client/enhancements.mjs` (which silently evaluated to `null || BizSimMark`) and declared `x-conforms-to: cockpit/ui::Client uses DSH native primitives, brand identity, and accessible responsive layout` in `.openspec.yaml`, rebuilding `packages/bizsim-pack/client/client.js`.

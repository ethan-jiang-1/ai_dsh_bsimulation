# Tasks: fix-cockpit-client-dsh-host-contracts

## 1. Align client layout and artifact-opening calls with DSH host

- [x] 1.1 Add RED regression tests in `tests/contracts/cockpit-client.spec.mjs` and `tests/contracts/cockpit-expert-onboarding.spec.mjs` covering `BUG-546` and `BUG-547`
- [x] 1.2 Replace `layout.openMainPanel` with `layout.selectPanel` in `registration.mjs` & `enhancements.mjs`, wire `openDocument` + projection `run.path` resolution in `tool-views.mjs`, and rebuild `packages/bizsim-pack/client/client.js`
- [x] 1.3 Run cockpit client tests, `pnpm test:client:whole`, `pnpm test:census -- --update`, and `pnpm verify:fast`

## 2. Sighting & Falsification

- [x] 2.1 Real entry: `LayoutController.selectPanel` verified via whole-client DSH `TestClient.start` suite; `openCaseDocument` / `openFile` verified against `ui-chat` workspace address contract
- [x] 2.2 Falsifier: Observed `U1=1`, `U2=1` before edits, and verified both cards individually via `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: Quickstart sample brief, header chip `Open all cases`, and `/bizsim cases` now switch to `Cases` via `layout.selectPanel`; `ExpertToolCard` resolves "Open artifact" against the active case `run.path` via `openDocument` or `<runPath>/<artifactRel>` rather than naked workspace `cwd`.
- 影响面: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host client API mismatch (`openMainPanel` vs `selectPanel`) and relative workspace `cwd` file resolution error
- 选层理由: `cockpit-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, and `pnpm test:client:whole` (`dsh-whole-client.vitest.ts`) assemble the real 66-plugin DSH Web client runtime and assert exact `LayoutController` and resource-address interactions without browser flake (`R-046`).
- 台阶: 2
- 实际跑了什么:
  - `pnpm build:client`
  - `node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/defensive-coverage.spec.mjs` -> 84/84 passed
  - `pnpm test:client:whole` -> passed (`1/1` Vitest assembled DSH Web suite)
  - `pnpm verify:fast`
  - `pnpm backlog:prove-red` on `BUG-546` and `BUG-547`
- 证据坐标:
  - `tests/contracts/cockpit-client.spec.mjs` (`openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel`)
  - `tests/contracts/cockpit-expert-onboarding.spec.mjs` (`ExpertToolCard resolves open artifact against cached runPath on workspace cwd`)
- 先红检查: Observed `U1=1`, `U2=1` prior to client source edits.
- 未执行的检查: full suite `pnpm test` and `pnpm test:mutants` run in final repository settlement immediately following this change.

## Deviation Register

- none: `--skip-specs` cluster alignment bringing client bundle calls in line with real DSH host APIs and `R-037`.

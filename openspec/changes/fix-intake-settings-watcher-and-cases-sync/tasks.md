# Tasks

## 1. Settings Truth, Native Input/Picker, Cases Recommendation, & Watcher Depth-0

- [x] 1.1 Add 8 RED regression tests in `tests/contracts/cockpit-settings-client.spec.mjs` (`BUG-550`, `BUG-558`, `BUG-571`), `tests/contracts/cockpit-intake-concierge.spec.mjs` (`BUG-553`, `BUG-561`), `tests/contracts/cockpit-surface.spec.mjs` (`BUG-568`, `BUG-573`), and `tests/contracts/cockpit-client.spec.mjs` (`BUG-555`).
- [x] 1.2 Implement fixes in `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Run affected suites + `pnpm test:bilingual` + `pnpm test:client:whole` + `pnpm test:census` + `pnpm verify:fast` + `pnpm openspec:check`, prove RED->GREEN via `pnpm backlog:prove-red` x8, and obtain independent `invoke_subagent` review (`seam: state`).

## 2. Sighting

- [x] 2.1 Real entry: Mounted 66-plugin DSH Whole-Client (`pnpm test:client:whole` 3/3), `SettingsTab`/`SettingsEntry`, `importFolderForSession`/`chooseProject`/`QuickstartDock`/`ImportFolderEntry`, `readCases`/`SessionHeaderChip`/`useCases`, and `watchWorkspaceFiles` contract suites
- [x] 2.2 Falsifier: Permanent tests across `cockpit-settings-client.spec.mjs`, `cockpit-intake-concierge.spec.mjs`, `cockpit-surface.spec.mjs`, and `cockpit-client.spec.mjs` fail red before implementation and pass after `pnpm build:client`

## Delivery Record

- 外部行为: `SettingsEntry` keeps persisted disk pace until `POST` succeeds and `Enter` submits non-empty custom text; custom `DshInput` renders single-bordered native `PRIMITIVES.Input` without double padding/overflow; failed `POST`/`GET` settings roll back optimistic selection and surface `.bsim-state--error` + retry buttons; directory picking prefers Desktop `__DSH_DIRECTORY_PICKER__`, maps `directory-picker/unavailable` to `no-picker`, locks/disables buttons while `picking`, and recovers cleanly on timeout; `Cases` rows and ambient chips suppress `recommendation` on `legacy`/`not_ready` runs; `useCases` carries ready `recommendation` and refreshes seeded/`noCase` slots cleanly; `watchWorkspaceFiles` tracks bound `runPath` artifact targets under `fs-local` `depth: 0`.
- 影响面: `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: settings optimistic state drift, native `Input`/picker contract mismatch, `picking` lock/timeout, premature `recommendation` leak, `passiveBySession` staleness, and `depth: 0` watcher miss
- 选层理由: Unit/contract harnesses exercise `settings.mjs`, `SettingsTab`, `importFolderForSession`, `chooseProject`, `readCases`, `SessionHeaderChip`, `useCases`, and `watchWorkspaceFiles` directly with real `client.js` bundle (`R-046`).
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test --test-timeout=15000 tests/contracts/client-modules.spec.mjs tests/contracts/cockpit-settings-client.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs tests/contracts/defensive-coverage.spec.mjs` (181/181 PASS), `pnpm test:bilingual`, `pnpm test:client:whole` (3/3 PASS), `pnpm test:census`, `pnpm verify:fast`, `pnpm openspec:check`
- 证据坐标: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- 先红检查: Observed all 8 new tests (`BUG-550`, `BUG-553`, `BUG-555`, `BUG-558`, `BUG-561`, `BUG-568`, `BUG-571`, `BUG-573`) fail before implementation edits; verified 181/181 GREEN after implementation and `pnpm build:client`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:page`, `pnpm test:mutants` (executed next in final 26-bug settlement)

## Deviation Register

- none

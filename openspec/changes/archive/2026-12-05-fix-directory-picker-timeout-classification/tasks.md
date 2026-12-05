# Tasks

## 1. BUG-594 Picker Timeout & Classification

- [x] 1.1 Write RED regressions in `tests/contracts/cockpit-intake-concierge.spec.mjs` (`BUG-594: default folder pick waits for a human decision instead of timing out at 10s`, `BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"`, and update `BUG-561` expected timeout code) and `tests/contracts/cockpit-cases-client.spec.mjs` (`pickProject` default >30s wait, explicit `cases.pickTimeout`, and `no-picker` -> `cases.pickUnavailable`), and observe RED failures.
- [x] 1.2 Implement `resolvePickerTimeoutMs` and `classifyPickerError` in `packages/bizsim-pack/src/client/async-guard.mjs`, wire them into `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` and `packages/bizsim-pack/src/client/surfaces/cases.mjs`, add bilingual `intake.err.pickerTimeout` and `cases.pickTimeout` keys (`dictionaries-{zh,en}-intake.mjs`, `dictionaries-{zh,en}.mjs`), add helper unit assertions in `tests/contracts/cockpit-view-model.spec.mjs`, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Update `_backlog/bugs/BUG-594-import-folder-picker-timeout.md` with RED/GREEN evidence + minimal fix-only reverse diff, move card to `已落修`, and verify `pnpm backlog:prove-red BUG-594-import-folder-picker-timeout`.

## 2. Sighting & Verification

- [x] 2.1 Real entry: blank Lead session `导入资料文件夹` (`ImportFolderEntry` / `QuickstartDock`) and empty-state `Cases` `选择项目目录`; verify default >30s human pick completes import/workspace selection and explicit timeout surfaces retryable timeout copy (`intake.err.pickerTimeout` / `cases.pickTimeout`) without showing `intake.err.noPicker` / `cases.pickUnavailable`.
- [x] 2.2 Falsifier: apply the reverse diff restoring `10000` ms default and `timeout -> no-picker` in `intake-actions.mjs` and `cases.mjs` via `pnpm backlog:prove-red BUG-594-import-folder-picker-timeout`; confirm named `BUG-594` test fails RED, then restore and confirm GREEN.
- [x] 2.3 Run `pnpm typecheck`, `pnpm openspec:check`, `pnpm test:coverage`, `pnpm test:client:whole`, and `pnpm verify:fast`.

## Delivery Record

- 外部行为: Default directory picking in `importFolderForSession` and `Cases` waits for a human OS dialog without a 10s client timeout, while explicit timeout surfaces `intake.err.pickerTimeout` / `cases.pickTimeout` and `no-picker` surfaces `intake.err.noPicker` / `cases.pickUnavailable`.
- 影响面: `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-view-model.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser client async timeout & error-classification drift
- 选层理由: `cockpit-intake-concierge.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-view-model.spec.mjs`, and `dsh-whole-client.vitest.ts` exercise the exact client modules, rolldown bundle, and DSH Cordis runtime deterministically with mocked timers (`t.mock.timers`) without flaky OS dialogs or browser E2E waits.
- 台阶: 3
- 实际跑了什么: `node --test tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-view-model.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs` (129/129 pass); `pnpm test:client:whole` (6/6 pass); `pnpm backlog:prove-red BUG-594-import-folder-picker-timeout` (RED -> GREEN); `pnpm typecheck` (PASS); `pnpm openspec:check` (PASS); `pnpm test:coverage` (2393/2396 pass; 3 expected pre-settle drift checks on `mutants.test.mjs` / `artifact-manifest.test.mjs` / `install-literals.test.mjs` before `export-dist` & `test:mutants --record-baseline`); `pnpm posttest:coverage` (PASS host 101 files + client 39 files); `pnpm verify:fast` (21/21 PASS); post-archive `pnpm export-dist && pnpm test:mutants --record-baseline && pnpm verify --strict-warnings`
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-594: default folder pick waits for a human decision instead of timing out at 10s`, `tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"`, `tests/contracts/cockpit-cases-client.spec.mjs :: pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails`, `tests/contracts/cockpit-view-model.spec.mjs :: resolvePickerTimeoutMs and classifyPickerError keep default human wait unbounded and distinguish timeout from no-picker`, `pnpm backlog:prove-red BUG-594-import-folder-picker-timeout`
- 先红检查: `node --test --test-name-pattern="BUG-594" tests/contracts/cockpit-intake-concierge.spec.mjs` (`'error' !== 'picking'`, `'no-picker' !== 'picker-timeout'`); `node --test --test-name-pattern="pickProject uses selection copy" tests/contracts/cockpit-cases-client.spec.mjs` (`'undefined' !== 'string'` for `cases.pickTimeout`)
- 未执行的检查: L4 human walkthrough (`T-023`); live Chrome E2E (`test:page:dsh`); full `pnpm test` + `export-dist` + `test:mutants` settled immediately after archive closeout

## Deviation Register

- none: all changes follow the planned `BUG-594` solo fix in `fix-directory-picker-timeout-classification`.

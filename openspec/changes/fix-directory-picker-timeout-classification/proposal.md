# Proposal: fix-directory-picker-timeout-classification

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

1. `BUG-594`: Both `importFolderForSession` (`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`) and `Cases` empty-state `pickProject` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) wrap `pickDirectoryFromHost` / `props.pickProject` in `createLatestAction().run(..., { timeoutMs: 10000 })`, imposing an arbitrary 10s client timeout on a native OS modal dialog waiting for a human decision (`NSOpenPanel` / `IFileOpenDialog` / `zenity` / `kdialog`), whereas `vendor/dsh` (`NativeDirectoryFlow` and `DirectoryPickerController.pick`) waits for the operator with no default client timeout.
2. When that 10s timer fires, both callers misclassify `{ code: 'timeout' }` into the "unsupported environment" bucket (`no-picker` -> `intake.err.noPicker` in `intake-actions.mjs`; `cases.pickUnavailable` in `cases.mjs`) and drop the user's subsequent directory selection as `stale`, while `cases.mjs` does not map `{ code: 'no-picker' }` to `cases.pickUnavailable`.

## 可观察断言

- 入口: Blank Lead session `导入资料文件夹` (`ImportFolderEntry` / `QuickstartDock`) and empty-state `Cases` `选择项目目录` (`Cases`).
- 看到: By default (no explicit `pickTimeoutMs`), picking a directory waits past 30s without timing out and completes `POST /bizsim/intake/import` (inserting `manifestRel`) or workspace registration; an explicit `pickTimeoutMs` timeout surfaces retryable timeout copy (`intake.err.pickerTimeout` / `cases.pickTimeout`), never `intake.err.noPicker` / `cases.pickUnavailable`, while real `no-picker` still surfaces `intake.err.noPicker` / `cases.pickUnavailable`.
- 反例: Re-introducing the 10s default timeout or folding `'timeout'` into `'no-picker'` / `cases.pickUnavailable` causes `BUG-594: default folder pick waits for a human decision instead of timing out at 10s` and `BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"` in `tests/contracts/cockpit-intake-concierge.spec.mjs` and the `pickProject` test in `tests/contracts/cockpit-cases-client.spec.mjs` to go red.

## What Changes

- Centralize directory-picker timeout resolution (`resolvePickerTimeoutMs`, defaulting to `0` = unbounded human wait unless an explicit positive finite `pickTimeoutMs` is passed) and 3-way error classification (`classifyPickerError`: `'no-picker' | 'timeout' | 'error'`) in `packages/bizsim-pack/src/client/async-guard.mjs`.
- Update `importFolderForSession` (`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`) and `Cases` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) to consume `resolvePickerTimeoutMs` and `classifyPickerError`, distinguish `'picker-timeout'` (`intake.err.pickerTimeout` / `cases.pickTimeout`) from `'no-picker'` (`intake.err.noPicker` / `cases.pickUnavailable`), and map `'no-picker'` in `Cases` to `cases.pickUnavailable`.
- Add bilingual `intake.err.pickerTimeout` and `cases.pickTimeout` keys across `dictionaries-zh-intake.mjs`, `dictionaries-en-intake.mjs`, `dictionaries-zh.mjs`, and `dictionaries-en.mjs`, and rebuild `packages/bizsim-pack/client/client.js`.
- 明确不做：不修改 `vendor/dsh/`（strictly read-only），不移除 `picking` 忙碌态或并发防重入守卫，不新增 HTTP 路由或更改 `POST /bizsim/intake/import` 契约，不自动发送消息。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`.
- Compatibility: Backwards-compatible bugfix within existing `cockpit/ui` requirements; existing `pickTimeoutMs` opt-in test hook remains supported for explicit bounded timeouts.
- Acceptance: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-view-model.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/client-modules.spec.mjs`, `pnpm test:client:whole`, `pnpm test:coverage`, `pnpm typecheck`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-594-import-folder-picker-timeout`
- change_count: 1
- this_change: fix-directory-picker-timeout-classification
- carried_issues: none
- why_this_many: one contract family — directory-picker wait budget & error classification shared between blank-Lead folder import and empty-state Cases project pick.
- not_split_because: both surfaces share `async-guard.mjs` (`createLatestAction`, `resolvePickerTimeoutMs`, `classifyPickerError`) and the same `cockpit/ui` picker recovery rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: How should BizSim client directory-picker actions budget waiting for a human OS dialog and classify `no-picker` vs `timeout` vs generic failure?
- adjacent contracts: `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`, `cockpit/ui::Cases hub lists, groups, previews, and opens cases read-only`, `cockpit/ui::Every cockpit string is bilingual and key-complete`
- evidence seam: Client contract suites (`cockpit-intake-concierge.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-view-model.spec.mjs`, `cockpit-client.spec.mjs`, `dsh-whole-client.vitest.ts`)
- not in scope: `vendor/dsh` edits, new backend routes, or changing intake ingestion (`POST /bizsim/intake/import`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/fix-directory-picker-timeout-classification`
- discovery entry: `_backlog/bugs/BUG-594-import-folder-picker-timeout.md`
- earliest capture layer: `tests/contracts/cockpit-intake-concierge.spec.mjs` + `tests/contracts/cockpit-cases-client.spec.mjs`

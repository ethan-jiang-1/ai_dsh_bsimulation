# Tasks

## 1. Settings validation and cross-tab sync

- [x] 1.1 Added failing regression tests in `tests/contracts/cockpit-settings-client.spec.mjs` covering `BUG-580` (empty custom blur rollback) and `BUG-584` (stale-tab save preserving persisted fields from another tab) (`2/2` observed RED).
- [x] 1.2 Extracted `persistedFieldValue` + `revertSettingsField`, added fresh `GET`-before-`POST` patch merge (`failedPatch` retry preserved) + `focus`/`visibilitychange`/`storage` listeners in `packages/bizsim-pack/src/client/settings.mjs`, updated `packages/bizsim-pack/src/client/surfaces/settings.mjs` empty-blur revert + single `saveGroup` helper, and rebuilt `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Verified `cockpit-settings-client.spec.mjs`, `cockpit-client.spec.mjs`, and `pnpm test:bilingual` (`136/136`).

## 2. Sighting

- [x] 2.1 Real entry: `SettingsTab` (`packages/bizsim-pack/src/client/surfaces/settings.mjs`) and `saveSettings` / `subscribeSettings` (`packages/bizsim-pack/src/client/settings.mjs`).
- [x] 2.2 Falsifier: Dropping `props.revert(field)` on empty blur breaks `BUG-580`, and bypassing the fresh `GET` patch merge in `saveSettings` breaks `BUG-584` via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: Blurring an empty `custom` setting rolls the radio selection back to the persisted value without writing to disk; saving one settings group reads and merges over the latest server snapshot so concurrent or stale browser tabs cannot overwrite another tab's saved fields.
- 影响面: `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-580-settings-custom-empty-keeps-checked-lie.md`, `_backlog/bugs/BUG-584-settings-cross-tab-clobber.md`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: client draft/persisted state drift and lost-update clobbering
- 选层理由: `tests/contracts/cockpit-settings-client.spec.mjs` executes `SettingsTab`, `packages/bizsim-pack/src/client/settings.mjs`, and real server `writeRunSettings`/`readRunSettingsResult` in-process via `hooksRuntime`, directly observing DOM `aria-checked` and persisted `_run-settings.json` on disk without browser harness flakiness.
- 台阶: 3
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs tests/contracts/cockpit-client.spec.mjs`, `pnpm test:bilingual` (`136/136` pass)
- 证据坐标: `tests/contracts/cockpit-settings-client.spec.mjs:1605-1710`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="empty custom pace rolls the checked radio back to the persisted value|BUG-584: a stale tab save cannot revert another tab's persisted field" tests/contracts/cockpit-settings-client.spec.mjs` -> 2 failed prior to implementation; 2 passed after implementation.
- 未执行的检查: `pnpm test:coverage` and `pnpm test:mutants` deferred to final settlement after all bug changes land.

## Deviation Register

- none: implementation and tests match the `seam: state` cluster plan cleanly.

# Proposal: fix-settings-validation-and-cross-tab-sync

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Run settings previously suffered from two client/server coherence defects:
1. `BUG-580`: Selecting `custom` on any group (`pace`/`evidence`/`output`), leaving the input empty, and blurring kept the `custom` radio checked (`aria-checked="true"`) while disk and `SettingsEntry` still held `persisted` (e.g. `auto` or `fast`).
2. `BUG-584`: Saving a single group in `SettingsTab` posted a full stale client snapshot (`settings`), silently overwriting another tab's already-persisted changes on disk and failing to sync across tabs.

## 可观察断言

- 入口: Cockpit Settings tab & Settings composer entry (`packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/settings.mjs`)
- 看到: Blurring an empty `custom` field rolls the checked radio back to the persisted value cleanly; saving any field in one tab reads and merges against the latest persisted workspace settings (`writeRunSettings` / `GET` -> merge patch -> `POST`) and broadcasts cross-tab updates via `focus`/`visibilitychange`/`storage` listeners so another tab's persisted fields are never clobbered.
- 反例: Drop `props.revert(field)` in `onBlur` (`packages/bizsim-pack/src/client/surfaces/settings.mjs`) or bypass the fresh server merge in `saveSettings` (`packages/bizsim-pack/src/client/settings.mjs`); the two new tests in `tests/contracts/cockpit-settings-client.spec.mjs` turn red.

## What Changes

- Extract `persistedFieldValue` and `revertSettingsField` in `packages/bizsim-pack/src/client/settings.mjs`, and invoke `props.revert(field)` on empty `custom` blur in `packages/bizsim-pack/src/client/surfaces/settings.mjs`.
- Pass field-scoped `patch` payloads from `SettingsTab` (`packages/bizsim-pack/src/client/surfaces/settings.mjs`) through `saveSettingsDraft` -> `saveSettings` (`packages/bizsim-pack/src/client/settings.mjs`), reading the latest workspace settings inside `writeChain` before `POST /bizsim/run-settings`, retrying failed patches cleanly (`failedPatch`), and syncing tabs on `focus`/`visibilitychange`/`storage`.
- 明确不做：Does not alter `_run-settings.json` schema version (`v: 1`), `POSTURE_MAP`, empty-custom 400 validation in `packages/bizsim-pack/src/lib/run-settings.mjs`, or `vendor/dsh/`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-580-settings-custom-empty-keeps-checked-lie.md`, `_backlog/bugs/BUG-584-settings-cross-tab-clobber.md`
- Compatibility: Preserves existing `saveSettings` / `saveSettingsDraft` 2-argument call signatures and `POST /bizsim/run-settings` payload contract.
- Acceptance: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `pnpm test:bilingual`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-580-settings-custom-empty-keeps-checked-lie`
- change_count: 1
- this_change: none
- carried_issues: `BUG-584-settings-cross-tab-clobber`
- why_this_many: Both bugs govern coherence between client draft/cache state and workspace `_run-settings.json` persisted state (`SettingsTab` + `packages/bizsim-pack/src/client/settings.mjs`).
- not_split_because: Extracting shared `persistedFieldValue` and refactoring `SettingsGroup` save/revert wiring touch the same lines in `packages/bizsim-pack/src/client/settings.mjs` and `packages/bizsim-pack/src/client/surfaces/settings.mjs`.
- landing_order: Land `packages/bizsim-pack/src/client/settings.mjs` helpers + patch-merge + cross-tab listeners and `packages/bizsim-pack/src/client/surfaces/settings.mjs` `revert`/group loop together, rebuild `client.js`, verify existing + new regression tests, prove RED via reverse patches, obtain independent subagent review (`seam: state`), and archive together.

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`
- seam: state
- bounded question: Do run settings drafts roll back cleanly on empty custom blur and preserve other tabs' persisted fields on concurrent or stale-tab saves?
- adjacent contracts: `cockpit/ui`
- evidence seam: L1 deterministic stateful contract tests in `tests/contracts/cockpit-settings-client.spec.mjs` against real `writeRunSettings` / `readRunSettingsResult` and host `hooksRuntime`
- not in scope: Server schema changes (`_run-settings.json` `v: 1`), `POSTURE_MAP`, or `vendor/dsh/`
- triggered policies: none

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `openspec/changes/fix-settings-validation-and-cross-tab-sync/`
- discovery entry: `docs/architecture/cockpit.md`
- earliest capture layer: `tests/contracts/cockpit-settings-client.spec.mjs`

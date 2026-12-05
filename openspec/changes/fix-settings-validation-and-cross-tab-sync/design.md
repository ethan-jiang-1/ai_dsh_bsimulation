# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-580` | Click `custom`, leave text empty, blur `<DshInput>` | `custom` radio remained checked while disk/entry stayed `persisted` | `tests/contracts/cockpit-settings-client.spec.mjs` :: `empty custom pace rolls the checked radio back to the persisted value` |
| `BUG-584` | Tab A saves `pace: fast` while Tab B (stale cache) saves `evidence: internal_data` | Tab B posted full stale snapshot, reverting `pace` to `auto` on disk | `tests/contracts/cockpit-settings-client.spec.mjs` :: `BUG-584: a stale tab save cannot revert another tab's persisted field` |

## Context

- Deterministic client state management (`packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`) paired with server atomic read/merge (`packages/bizsim-pack/src/lib/run-settings.mjs`).
- Checked rejected: none (`cockpit` rejected routes checked; no rejected seam touched)

## Goals / Non-Goals

- Goals: Keep checked radio state faithful to persisted state when an empty `custom` draft blurs; preserve cross-tab edits during saves without breaking existing full-payload tests; add cross-tab listeners (`focus`, `visibilitychange`, `storage`) with clean teardown.
- Non-Goals: Changing server `_run-settings.json` file format (`v: 1`), `POSTURE_MAP`, or `vendor/dsh/`.

## Decisions

1. Extract `persistedFieldValue(persisted, field)` in `packages/bizsim-pack/src/client/settings.mjs` (shared between `settingsForSave` and `revertSettingsField`) and invoke `revert(field)` on empty `onBlur` in `packages/bizsim-pack/src/client/surfaces/settings.mjs`.
2. Parameterize `SETTING_GROUPS` in `SettingsTab` through one shared `saveGroup(field, customText)` helper that sends a field-scoped `patch` (`{ [field]: value, [field + '_text']: text }`) alongside optimistic draft state.
3. Inside `saveSettings` (`writeChain`), when `patch` is present, fetch fresh `GET /bizsim/run-settings`, merge `{ ...remote, ...patch }` via `settingsForSave`, POST the merged object, persist `failedPatch` on failure for Retry, and emit/subscribe `focus`/`visibilitychange`/`storage` refresh events (skipping refresh while saving/loading or while a user has an active empty custom input draft).

## Alternatives

- Wait to strip `POST /bizsim/run-settings` requests down to partial-only objects without fetching `remote` — rejected because stateless existing tests (`cockpit-settings-client.spec.mjs` lines 281 & 332) verify that preserved sibling fields (`pace`, `locale`) stay intact across a group save even on minimal mock responders; fetching `GET` inside `writeChain` merges the real server snapshot safely for both real host routes and stateless mocks.
- Promote to openspec/rejected/: no (local state-sync bugfix within existing `cockpit/projection` run-settings contract)

## Risks / Trade-offs

- Each user-initiated group save incurs one extra lightweight `GET /bizsim/run-settings` inside `writeChain` (~1ms local loopback), which only runs on explicit clicks/blurs and ensures cross-tab consistency.

## Migration Plan

none

## Open Questions

none

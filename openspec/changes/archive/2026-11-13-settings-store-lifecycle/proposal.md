# Proposal: settings-store-lifecycle

## Why

The run-settings store is now shared by the page and composer entry, but its
lifecycle is still one-shot and unordered. Four observed defects:

- [`BUG-026-settings-locale-save-race`](../../../../_backlog/_archive/bugs/BUG-026-settings-locale-save-race.md)
  (P2): a delayed locale POST can overwrite a later user pace save.
- [`BUG-027-settings-locale-write-failure-not-retried`](../../../../_backlog/_archive/bugs/BUG-027-settings-locale-write-failure-not-retried.md)
  (P2): a failed locale write leaves the optimistic locale in memory, so the
  store thinks it is recorded and never retries; H0 can fall back to `zh`.
- [`BUG-030-settings-read-failure-no-retry`](../../../../_backlog/_archive/bugs/BUG-030-settings-read-failure-no-retry.md)
  (P2): a failed GET leaves the cache in an error state; a second consumer does
  not retry and the entry stays unavailable.
- [`BUG-031-settings-workspace-stale-after-session-clear`](../../../../_backlog/_archive/bugs/BUG-031-settings-workspace-stale-after-session-clear.md)
  (P2): a session cwd that becomes empty keeps the old workspace, so a settings
  edit can be written to the previous project.

## What Changes

- Serialize settings POSTs per workspace in call order; ignore an older
  response; a locale sync patches the persisted snapshot and never overwrites a
  newer user save.
- Retry a failed read and a failed locale write a bounded number of times
  (250 ms / 500 ms steps, max 2), or immediately on the next subscriber; a
  success resets the counter; no unbounded loop.
- Clear the settings workspace when the session cwd becomes empty; fall back to
  the startup workspace lookup or the no-workspace state.
- Tests in the real-bundle hook harness for all four flows.
- 明确不做：a server-side revision/CAS field; changing the route's full-object
  semantics; a language control; persisting unsaved drafts.

## Capabilities

### New Capabilities

- none: `cockpit` owns the client settings store.

### Modified Capabilities

- `cockpit`: add a lifecycle requirement for serialized writes, bounded
  recovery, and workspace clearing; the existing page/entry requirements keep
  their behavior.

## Impact

- Owner files: `src/client/parts/31-settings-store.js`,
  `src/client/client.js` (generated), `tests/contracts/cockpit-settings-client.test.mjs`.
- Compatibility: the success path and route shape are unchanged; the store adds
  ordering and recovery around the same GET/POST. A transient failure now
  recovers instead of sticking; a delayed locale write no longer wins over a
  newer user save.
- Acceptance: targeted hook tests + `pnpm test` / `pnpm verify:fast`; no product
  file other than the generated client bundle.

## Decomposition

- source_issue: `BUG-026-settings-locale-save-race`
- change_count: 1
- this_change: 1/1
- carried_issues: none
  `BUG-030-settings-read-failure-no-retry`,
  `BUG-031-settings-workspace-stale-after-session-clear` (linked at apply
  time; same store lifecycle)
- why_this_many: all four are one shared-cache lifecycle; splitting them would
  leave the store with half a write order or half a retry.
- not_split_because: the queue, the retry policy, and the workspace reset share
  one cache entry and one effect graph.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit` (client settings store)
- seam: ui
- bounded question: How does one workspace settings cache stay ordered,
  recoverable, and attached to the current session?
- adjacent contracts: the settings route (full-object writes, locale
  preservation), the H0 language handoff, the composer entry fallback.
- evidence seam: the real client bundle under the function-component hook
  harness; request/response ordering controlled by the test fetch.
- not in scope: server revision/CAS; a second store; a language control.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the per-workspace settings cache in
  `src/client/parts/31-settings-store.js`
- discovery entry: settings page / composer entry
- earliest capture layer: the client settings store

# Proposal: cockpit-cases-settings-freshness

## Why

Two client stores lose the newest fact they already have:

- the cases home subscribes to the workspace list but its fetch effect depends on the
  path string and the manual refresh counter, not the list revision: a phase/question
  change under the same paths re-renders stale rows. When a refresh fails, the rows are
  kept in the store but the page returns the error branch first, blanking the home.
- the settings store keeps its rows, but a save that fails without carrying `locale`
  leaves a pending locale handoff waiting forever (it only retries on the locale write's
  own failure), and a read that a save superseded still applies its *failure* (the
  success branch is guarded, the catch is not), replacing a saved form with an error.

Cards: [`BUG-141`](../../../_backlog/bugs/BUG-141-cases-no-refetch-on-list-change.md)
(primary), [`BUG-145`](../../../_backlog/bugs/BUG-145-cases-error-hides-last-rows.md),
[`BUG-160`](../../../_backlog/bugs/BUG-160-settings-locale-starved-by-failed-save.md),
[`BUG-161`](../../../_backlog/bugs/BUG-161-settings-read-after-save-stale.md).

## 可观察断言

- 入口: the Cases home and the run-settings page, observed through the client contracts
  and e2e lanes.
- 看到: a same-path list revision refetches and renders the new phase; a failed refresh
  keeps the row and names the failure; a failed pace save still writes the active locale;
  an old read that a save superseded does not replace the saved form.
- 反例: restore any one dependency/guard; its named regression goes red.

## What Changes

- `src/client/store.mjs`: `useCases` depends on the workspace-list revision.
- `src/client/surfaces/cases.mjs`: the error page only replaces a home with no rows; with
  rows it renders an error note above them.
- `src/client/settings.mjs`: a failed save schedules the pending locale handoff; a read's
  failure is ignored when a save superseded it.
- `src/client/client.js` is rebuilt; four regressions.
- 明确不做：changing the routes, the settings schema, the locale values, or the retry
  budgets.

## Capabilities

### New Capabilities

- none: it fixes two client stores' freshness.

### Modified Capabilities

- `cockpit`: the cases home refetches on a list revision and keeps rows on a failed
  refresh; the settings store hands a pending locale off after a failed save and ignores a
  read a save superseded.

## Impact

- Owner files: `packages/bizsim-pack/src/client/{store,settings}.mjs`,
  `src/client/surfaces/cases.mjs`, `src/client/client.js`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`,
  `tests/contracts/cockpit-settings-client.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: a normal load/refresh and a save that carries the locale behave as
  before; the bundle is rebuilt.
- Acceptance: the four regressions red before the change and green after; `pnpm
  build:client`, the spec/e2e lanes, `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-141-cases-no-refetch-on-list-change`
- change_count: 1
- this_change: none
- carried_issues: `BUG-145-cases-error-hides-last-rows`,
  `BUG-160-settings-locale-starved-by-failed-save`, `BUG-161-settings-read-after-save-stale`
- why_this_many: one freshness rule over two client stores.
- not_split_because: both are "keep the last good face and let the newest write win" in the
  same bundle and lane.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `useCases`'s deps and the Cases error branch; the settings store's
  handoff/read guards
- seam: state
- bounded question: Which fact does a list or form show after a refresh or a save?
- adjacent contracts: the workspace list service, the settings route, the locale handoff.
- evidence seam: the cases component with a notifying list; the settings store with a
  deferred save/read.
- not in scope: the routes, the schema, or the retry budgets.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `store.mjs`/`settings.mjs`/`surfaces/cases.mjs`
- discovery entry: the Cases home and the settings page
- earliest capture layer: the fetch/apply guard

# Proposal: run-settings-entry-pace

## Why

The archived `run-settings` card's B1/B3 promised a composer entry that reads
`设置 · 自动` and follows the selection (`设置 · 快` after a save). The entry
renders a fixed `t('settings.entry')`; the settings page keeps its values in a
local cache the entry never observes, so the human cannot confirm the pace
before starting. The defect is
[`BUG-021-run-settings-entry-label-static`](../../../../_backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md)
(P2).

## What Changes

- The composer entry SHALL render `设置 · <pace>` (`Settings · <pace>`) from the
  workspace's shared run-settings state: `设置 · 自动` by default, `设置 · 快`
  after a save, without a page refresh.
- The label SHALL be a pure formatter over the resolved zh/en dictionaries, with
  deterministic copy for loading, read failure, save failure, and no workspace;
  a failed or loading read SHALL NOT claim a pace.
- 明确不做：a language control; a popup; a second settings store; changing the
  H0 read path; a settings page redesign.

## Capabilities

### New Capabilities

- none: `cockpit` owns the composer entry and the settings cache.

### Modified Capabilities

- `cockpit`: a new requirement fixes the entry label's source, format, and
  no-claim states.

## Impact

- Owner files: `src/client/parts/54-surfaces-settings.js` (formatter + entry),
  `src/client/parts/60-registration.js` (export), the zh/en dictionaries,
  `docs/design/40-cockpit.md`, `docs/spec-trace.md`.
- Compatibility: the entry is a label change over the existing shared settings
  cache (landed with the language handoff); no route, file, or H0 behavior
  changes. The slot registration's own `label` stays the feature name.
- Acceptance: a keyless formatter test over all five pace values in zh and en
  plus the no-claim states; a component mount that changes the pace and sees the
  entry text change without a remount; `pnpm test`, `pnpm verify:fast`,
  `pnpm openspec:check`.

## Decomposition

- source_issue: `BUG-021-run-settings-entry-label-static`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one visible promise on one surface.
- not_split_because: the formatter and the subscription are one behavior; a
  static formatter without the shared cache would go stale, and a subscription
  without the formatter has nothing to render.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: How does the composer entry show the pace the next H0 will
  actually use, and update when it changes?
- adjacent contracts: the run-settings cache; the `start` skill's read of the
  same file.
- evidence seam: a pure label test and a two-component mount (page + entry) on
  the real bundle.
- not in scope: the slot-registration label; a settings popover; changing the
  page layout.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `54-surfaces-settings.js` `settingsEntryLabel` + the shared
  settings cache
- discovery entry: the composer settings entry
- earliest capture layer: the settings page save

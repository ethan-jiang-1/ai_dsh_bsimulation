# Proposal: retired-entry-carrier-guard

## Why

`retired-entry-sweep` retired the `新建推演` entry, but the same fact still
lives in two live carriers it missed: the cockpit spec's **Purpose** still lists
the retired tab and the client README's module table still says
`surfaces/cases.mjs` renders "the create form"
([BUG-196](../../../_backlog/bugs/BUG-196-retired-entry-sweep-leftovers.md)). The
guard itself is the third copy: a hand-written seven-file list that cannot see a
new carrier. A future agent reading the Purpose or the module table would
re-introduce the entry the sweep just deleted.

## 可观察断言

- 入口: the cockpit spec's Purpose paragraph and the client README's module table;
  the `cockpit-client` guard test.
- 看到: the Purpose names the four live tabs (`BizSim Cockpit / Cases / Process /
  Run settings`) and no retired entry; the module table describes the Cases page
  only; the guard scans every tracked file for the retired token (history aside)
  instead of a fixed list.
- 反例: restore `新建推演` in the Purpose or "the create form" in the module table;
  `the retired entry has no live carrier` goes red.

## What Changes

- The cockpit spec Purpose names the four live tabs; the client README module
  row describes the Cases page, not a create form.
- The guard derives its assertion from the live registration: the tab labels come
  from the registration/dictionary, and the carrier set is `git ls-files` minus
  the recorded history and the ledger (`_backlog/**`, the change archive,
  `docs/decisions.md`) and minus the two files that must name the token to assert
  its absence.
- A MODIFIED `cockpit` requirement records the carrier rule so the behavior has a
  contract, not only a test.
- 明确不做：no new entry, no tab registration change, no route removal, no copy
  change, no rewrite of archived history.

## Capabilities

### New Capabilities

- none: `cockpit` owns the entry and its documented carriers.

### Modified Capabilities

- `cockpit`: the one entry and the four live tabs are one fact; every live
  carrier derives from the registration and no retired entry appears in one.

## Impact

- Owner files: `openspec/specs/cockpit/spec.md` (Purpose),
  `packages/bizsim-pack/src/client/README.md`,
  `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: the four live tabs, the one entry, and `POST /bizsim/cases/new`
  are unchanged; only a stale carrier and the guard change.
- Acceptance: the guard is red on the old Purpose/table and green after; a new
  live file that names the retired entry fails without editing a list; the
  registration-derived tab assertion passes.

## Decomposition

- source_issue: `BUG-196-retired-entry-sweep-leftovers`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family: the live entry and the tab set are one fact
  every carrier derives from.
- not_split_because: the spec Purpose, the module table, and the guard are the
  same missed-carrier fact on the same owner.
- landing_order: 1/1.

## Change Focus

- primary owner: the documented carriers in `openspec/specs/cockpit/spec.md` and
  `packages/bizsim-pack/src/client/README.md`, plus the guard
- seam: ui
- bounded question: which live carrier may name the retired entry, and what does
  the guard derive from?
- adjacent contracts: the one-entry requirement; the four registered tabs; the
  install manual's tab list.
- evidence seam: the client registration and the tracked tree.
- not in scope: the retired history, the intent ledger, a copy change, or a new
  entry.
- triggered policies: `CHARTER.md` (one vocabulary; a guard derives from its
  owner)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the live registration's tab set and the one-entry rule
- discovery entry: the cockpit spec Purpose and the client README module table
- earliest capture layer: the carrier guard

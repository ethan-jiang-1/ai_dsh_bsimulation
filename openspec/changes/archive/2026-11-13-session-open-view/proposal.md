# Proposal: session-open-view

## Why

`session-binding-ownership` made `state.session_id` an owner: the host route,
the auto-link, and `bsim session` refuse a different session. The Cases list
still opens every run by minting a new session and POSTing
`/bizsim/session/enter`, so opening an already-bound case now fails with
`already linked to <owner>`. The guard is correct; the open path has no
read-only mode. Before the guard, the same path silently replaced the owner —
the bug the guard exists to prevent. Observed defect:
[`2026-11-13-cases-open-owned-case`](../../../_backlog/_archive/bugs/2026-11-13-cases-open-owned-case.md)
(P1).

## What Changes

- `/bizsim/session/enter` accepts `mode: view`: set the live session's working
  directory to the run so the projection reads it, without changing
  `state.session_id` and without attaching. The default `mode` stays `bind` and
  still refuses a different owner.
- The Cases open path sends `mode: view` for a row whose `session` is `linked`,
  and keeps `bind` for an unlinked row (first binder wins as before).
- Tests cover the view route (owner unchanged, directory set) and the client
  request (linked → view, unlinked → bind); the bind refusal stays 400.
- 明确不做：no force flag, no owner transfer, no new state field, no change to
  D122's bind refusal or the client's session-id bind predicate.

## Capabilities

### New Capabilities

- none: `cockpit` owns the bind route and the Cases open path.

### Modified Capabilities

- `cockpit`: `The client binds the run created by its session` adds a read-only
  view request that points at another session's run without binding it.

## Impact

- Owner files: `src/cockpit/routes.mjs` (pass the mode),
  `src/host/workspace.mjs` (`enterSession` view mode),
  `src/client/parts/51-surfaces-cases.js`, `src/client/parts/52-surfaces-actions.js`.
- Compatibility: a linked case still opens; its owner and trace/publish
  provenance stay the recorded session. An unlinked run still binds to the
  first session. A caller that omits `mode` keeps the old bind semantics.
- Acceptance: route view 200 + owner unchanged; client linked row sends `view`,
  unlinked row sends `bind`; bind foreign owner still 400; `pnpm test` /
  `pnpm verify:fast` green.

## Decomposition

- source_issue: `2026-11-13-cases-open-owned-case`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one read-only view seam between the guard and the Cases open
  path.
- not_split_because: the route mode and the client request are one behavior; a
  route-only fix leaves the client failing, a client-only fix has no legal route.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit` bind route + Cases open path
- seam: ui
- bounded question: How does a session open another session's case without
  taking ownership?
- adjacent contracts: D122 owner guard; D119 creating-session binding; the
  cockpit "Open a case" scenario.
- evidence seam: `tests/lib/cockpit/cockpit.test.mjs` (route) and
  `tests/contracts/cockpit-client.test.mjs` (request mode).
- not in scope: owner transfer, force flags, new state.
- triggered policies: none

## Approval

- none: not a protected surface; the owner rule is unchanged.

## Routing

- class: contract
- single home: `/bizsim/session/enter` mode and the Cases open path
- discovery entry: Cases `打开` on a linked case
- earliest capture layer: `enterSession`

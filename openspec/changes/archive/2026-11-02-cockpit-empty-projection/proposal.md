# Proposal: cockpit-empty-projection

## Why

A new user picks a project folder, switches to the Decision tab, and reads
`暂时读不到这个案件: projection HTTP 404` in a red box. Nothing failed: the session
simply has no case yet. The panel is the product's first screen, and it opens on a
developer status line.

Two defects make that happen. The host answers the same 404 to "this session has
no case" and to "that path is not a run bundle", so a client cannot tell empty from
broken. And the client prints the raw `HTTP <status>` into the panel, which is not
a sentence any manager should meet, even when something really is wrong.

## What Changes

- The two read routes answer 404 with a `code`: `no-run` when nothing is bound to
  the session, `not-a-run` when the named path is not a run bundle, `no-final`
  when the case exists but has no FINAL yet.
- The client classifies a failed projection read from that code: no case → an
  empty state naming the next step; anything else → a retry sentence. Neither
  shows an HTTP status.
- The three tabs (Brief, Decision, Process) share the classification.
- 明确不做：changing how a case is created or bound, adding a second creation
  route, or touching the projection payload itself.

## Capabilities

### New Capabilities

- none: `cockpit` owns the projection transport and its empty states.

### Modified Capabilities

- `cockpit`: a session without a case reads as empty with a next step, and the
  read routes' refusals are distinguishable.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`,
  `packages/bizsim-pack/src/client/client.js`,
  `tests/lib/cockpit/cockpit-cases.test.mjs` (route codes),
  `tests/contracts/cockpit-client.test.mjs` (classification, empty state),
  `docs/spec-trace.md`.
- Compatibility: the projection payload is unchanged; only the 404 bodies gain a
  `code` member, which an older client ignores.
- Acceptance: no-case sessions render the empty state; another failure renders the
  retry sentence; both codes are asserted on the wire.

## Decomposition

- source_issue: `2026-11-02-projection-404-empty-case`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one observable behavior with two halves (host code, client
  classification) that only makes sense together.
- not_split_because: fixing the client alone would guess at the cause; fixing the
  host alone leaves the status code on screen.
- landing_order: cockpit-empty-projection

## Change Focus

- primary owner: `openspec/specs/cockpit/spec.md`
- seam: ui
- bounded question: how does a cockpit panel tell "nothing here yet" from
  "something is broken", and does it ever show a person an HTTP status?
- adjacent contracts: `deployment` (workspace resolution feeds the read routes)
- evidence seam: route tests (`tests/lib/cockpit/cockpit-cases.test.mjs`) and
  client render tests (`tests/contracts/cockpit-client.test.mjs`)
- not in scope: case creation, session binding, projection content
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: the Decision tab's empty state
- earliest capture layer: the 404 body's `code`

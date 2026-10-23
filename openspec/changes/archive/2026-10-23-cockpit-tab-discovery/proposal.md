# Proposal: 2026-10-23-cockpit-tab-discovery

## Why

The cockpit bundle was in the Web boot graph but the tab type had no `guide`
entry, so the right-sidebar Start page did not list it. A live dev profile
confirmed the only capsules were Workspace files and New terminal. A reviewed
run without an H1 `review_route` also reported `candidate_disposition` as the
pending HITL, skipping the review route.

## What Changes

- Add one `guide` entry to the cockpit tab definition: `BizSim Cockpit`, order
  40, with a one-line description.
- The projection returns `review_route` at `reviewed` until that decision is
  recorded, then `candidate_disposition`.
- Update the client/projection tests and the cockpit design.
- No state/route/write change; one small `cockpit` change.
- 明确不做：no auto-open, no new page route, no HITL answer control.

## Capabilities

### New Capabilities

- none: `cockpit` owns the tab and projection.

### Modified Capabilities

- `cockpit`: discoverability and the pending-HITL ordering.

## Impact

- Owner files: `src/client/client.js`, `src/cockpit/projection.mjs`,
  tests, `docs/design/40`.
- Compatibility: additive; an already-open tab is unaffected.
- Acceptance: Start shows the capsule; picking it opens the tab; reviewed
  no-route reports `review_route`; tests green.

## Decomposition

- source_issue: `2026-10-23-cockpit-tab-discovery`
- change_count: 1
- why_this_many: one discoverability/HITL fix in one capability.
- not_split_because: both are the same observed cockpit acceptance gap.
- landing_order: 1/1

## Change Focus

- primary owner: `cockpit`
- seam: UI read path
- bounded question: can a user find the tab, and does it show the next HITL?
- adjacent contracts: I3 (H1 route), I10 (cockpit).
- evidence seam: `tests/contracts/cockpit-client.test.mjs`,
  `tests/lib/cockpit.test.mjs`, live dev screenshots.
- not in scope: write paths, auto-open, a second answer path.
- triggered policies: none.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: the live screenshot request is the trigger; keep the cockpit
  read-only and use one change.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/client/`,
  `packages/bizsim-pack/src/cockpit/`, tests, design/40.
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: `_backlog/issues/2026-10-23-cockpit-tab-discovery.md`
- earliest capture layer: the client mount test and the live page probe

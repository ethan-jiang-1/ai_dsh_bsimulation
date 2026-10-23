# Design

## Context

`ctx.sidebarRightTabs.register({id, kind, title})` made the tab type valid but
not discoverable: the Start page (the guide) renders only `guide` entries. A
live dev profile showed Workspace files + New terminal, no BizSim. The
projection also checked `candidate_disposition` before `review_route`, so a
reviewed run that had not recorded H1 appeared to be waiting for H2.

## Goals / Non-Goals

Goals: list the cockpit on the Start page; open it by picking the capsule; show
`review_route` before H2; keep the tab read-only.

Non-goals: auto-open a cockpit for every session, a new route, a second answer
path, or a new state field.

## Decisions

1. **Guide entry:** add `guide: [{id, order: 40, title: 'BizSim Cockpit',
   description: 'Read-only run state...'}]` to the tab definition. Picking it
   opens the existing kind; no new route.
2. **HITL order:** at `reviewed`, if no `review_route` exists, return
   `review_route`; only after it exists return `candidate_disposition`.
3. **Tests:** extend the client mount test to assert the guide entry; change the
   projection test to expect `review_route` before H1.
4. **No lifecycle change:** the tab is still a page type; no auto-open and no
   write.
5. **Live evidence:** the dev Web profile showed the capsule and rendered the
   cockpit; screenshots are runtime artifacts, not committed.

## Alternatives

- **Auto-open the tab:** the right sidebar layout is user-owned; surprising.
- **A new shell entry/button:** forks the shell; the guide entry is the shipped
  discovery seat.
- **Keep `candidate_disposition` first:** hides the review-route decision and
  suggests a decision that is not yet legal for a decision_review without a
  candidate.

## Risks / Trade-offs

- The guide capsule adds one Start-page row; the guide is designed for entries.
- The HITL order changes only the projection; the decision ledger is unchanged.
- A live screenshot still needs a built Web client; this change has the live
  evidence from the user-requested run.

## Migration Plan

None; no state or route change. A page reload picks up the new bundle.

# Design

## Context

D71 made case-root discovery four steps and gave `deployment` the owner. D84 made `init` persist the submitted question while H0 pending is derived from an explicit confirmation. `run-protocol` still carries the pre-D71 three-step resolver and the pre-D84 "H0 replaces the pending question" wording.

## Goals / Non-Goals

- Goal: one owner for case-root discovery; `run-protocol` delegates to `deployment`.
- Goal: `init`, `list`, and `CURRENT` agree that a submitted question stays pending until `frame_run confirm`.
- Non-goal: change init/list behavior, the phase graph, or the H0 decision rows.

## Decisions

- `A case entry and discovery are relocatable` keeps the relocatable wrapper and relative-path rules, and delegates the resolver to `deployment` with the four-step summary in parentheses.
- `The H0 question is the cover question` says init seeds the submitted question or a pending placeholder; only `frame_run confirm` records the exact question; `(H0 pending)` covers empty, placeholder, and unconfirmed.
- The existing `Before H0` and `After H0` scenarios stay; a submitted-question scenario is added so D84's init behavior is observable.

## Alternatives

- Restate the four steps in `run-protocol`: rejected — it would restore two owners for the resolver.
- Keep "H0 replaces the pending question": rejected — it contradicts D84 and the init test.
- Delete the cover-question requirement and rely on `H0 writes a confirmed frame`: rejected — `list`/`CURRENT` still need a named read rule.

## Risks / Trade-offs

- Delegating across capabilities makes the reader follow one link; the summary keeps the order visible and the deployment requirement remains the owner.
- The new submitted-question scenario is stricter than the old text; the code already passes it.

## Migration Plan

1. Write the delta with two MODIFIED requirement blocks.
2. Keep the trace rows; confirm neither proof file changed.
3. Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; archive with the issue linked.

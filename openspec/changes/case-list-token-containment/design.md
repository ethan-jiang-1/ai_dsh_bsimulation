# Design

## Context

Plane: deterministic software plane. One page probe (`probes/e2e/dom-replay.ts`)
drives the real client bundle through CDP and returns `checks` per surface.

- Checked rejected: repo (R-050 red-first, R-052 lane suffixes). None forbids this.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-766 | a 400-character unbroken title | the list widens and the row actions leave the viewport | `probes/e2e/dom-replay.ts` `casesLongTokenReplay` → `checks.zeroMasterOverflow` + `checks.actionsInsideViewport` (in the probe verdict) |

## Goals / Non-Goals

- Goal: one runnable observation of the desktop layout.
- Non-goal: touching the CSS (already landed) or adding a gate.

## Decisions

- **Standalone, not extracted**: `casesLongTokenReplay` is its own view. The
  extraction the first draft described did not happen; the mobile view's body is
  coupled to its detail/error path and parameterising it was more risk than a
  second boot of the same primitives.
- **Measure the list, not a card**: the defect widens `.bsim-cases-master` (the
  grid), so the observation is that element's `clientWidth/scrollWidth` plus each
  `.bsim-case` action button's `right`.
- 明确不做：no CSS change, no new gate, no matrix change.

## Alternatives

- Assert the CSS rules statically: asserts the implementation, not the layout.
- Promote to openspec/rejected/: no (local)

## Risks / Trade-offs

- A new surface adds ~5s to `test:page`; acceptable for the only observation of this
  class.

## Migration Plan

none: no artifact format moves.

## Open Questions

none

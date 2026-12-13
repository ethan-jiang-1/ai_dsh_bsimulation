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

- **Extract, do not duplicate**: `casesMobileErrorReplay` already boots the real
  Cases component, seeds fixture payloads, and reads a `data-*` attribute back. Its
  body becomes `renderCasesSurface({ width, height, attribute, measure })`; the
  390 view and the new 1280 view are two calls.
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

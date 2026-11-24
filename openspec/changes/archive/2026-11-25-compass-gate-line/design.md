# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-280` | a reader follows the compass Gate line | it omits `brief`, so the page understates the gate set | `tests/lib/run/state.e2e.mjs :: the compass Gate line names exactly the gates phaseGates returns` |

## Context

`navigation.mjs` hand-listed gates for each target; `check.mjs` owns `phaseGates`.

## Goals / Non-Goals

- Goals: one source; the compass cannot drift again.
- Non-Goals: the gate graph, the other compass lines, `advance`.

## Decisions

- Every target's list becomes `phaseGates(state.run_type, target)`, so a new gate or a schema-scoped gate appears in the compass automatically.
- The navigation e2e's expected arrays are updated to the graph (they encoded the drift).

## Alternatives

- Keeping a hand list and adding `brief`: rejected — it is the second copy that drifted.

## Risks / Trade-offs

- A schema-scoped gate now silently disappears from a legacy run's compass, which matches what `advance` would run.

## Migration Plan

- None.

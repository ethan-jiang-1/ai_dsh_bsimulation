# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-260` | `pev/a/iter-1` and `pev/a/iter-01` | the gate picks one by list order; `pevAttempts` counts two rounds | `tests/lib/gates/artifact-gates.spec.mjs :: pev rejects two lane directories that name the same numeric iteration` |
| `BUG-265` | a repeated `DEC-*` row, or the newest row deleted between decisions | duplicates read silently; the number is recycled | `tests/lib/run/run.spec.mjs :: a duplicate DEC id fails and a deleted id is never reused` |

## Context

`checkPev` sorts lane directories by number and takes the last; `pevAttempts` appends per directory. `decisionRows` parses rows without a seen-set, and `nextDecisionId` reads only the file.

## Goals / Non-Goals

- Goals: numeric uniqueness per lane; a repeated DEC id is malformed; an issued id is never reused.
- Non-Goals: the retry cap, the decision schema, legacy runs.

## Decisions

- Duplicate lane numbers are one error naming both directories; the gate still checks the remaining lanes.
- `decisionRows` throws `GrammarError(G8)` on a repeat: every consumer (ledger, gates, cockpit) then classifies it through the existing artifact-error path.
- `nextDecisionId` takes the max of the ledger and `state.active_decision`, the one durable record of the last issue.

## Alternatives

- Deduplicating silently in `decisionRows`: rejected — a repeated id is a corrupt ledger, not a formatting quirk.
- A monotonic counter column in `state.json`: rejected for a bug fix — it changes the schema.

## Risks / Trade-offs

- A hand-edited ledger with a duplicate now fails the gates that read it; that is the point.

## Migration Plan

- None.

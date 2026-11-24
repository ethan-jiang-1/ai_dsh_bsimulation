# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-252` | `VERDICT: fail`, an empty `Findings` table, and a `DISPOSITION.md` with no disposition table | the gate reports only the verdict mismatch; `## Next` is never checked because the function returned early | `tests/lib/gates/artifact-gates.spec.mjs :: pev gate still requires DISPOSITION.md ## Next when Disposition table is absent` |

## Context

`checkDispositions` treated "no table" as "nothing to check" and returned. The `## Next` rule lived below that return, so it was reachable only when a table existed — the opposite of the case it protects (a lane that failed but wrote no dispositions).

## Goals / Non-Goals

- Goals: `## Next` is checked for every iteration; row rules run only when a table exists.
- Non-Goals: disposition enums, hook results, or verdict parsing.

## Decisions

- Split the row rules into `checkDispositionRows` so the top-level function reads as three independent rules: table presence, row correctness, next step.
- Keep the missing-table error only when findings exist (`findingIds.size > 0`), preserving the previous tolerance for a finding-free iteration while still requiring `## Next`.

## Alternatives

- Duplicating the `## Next` check above the early return: rejected — two copies of one rule drift.

## Risks / Trade-offs

- A lane that failed with no findings and no `## Next` now fails the gate; that is the spec's requirement.

## Migration Plan

- None.

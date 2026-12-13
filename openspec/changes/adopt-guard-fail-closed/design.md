# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-740 | `bsim decide adopt` with `assessment/DECISION.json` absent (v12), or with a non-object `conditions` element | adoption recorded with no guard check; raw `TypeError` on the null element | `tests/cli/commands.spec.ts :: bsim decide adopt fails closed on missing DECISION.json at v12 and rejects non-object conditions without TypeError` |

## Context

- Deterministic software plane: `appendDecision` (`src/lib/ledger.ts`) is the one writer of a decision row and owns the H2 disposition guard; `adoptionGuardsOpen` (`src/lib/brief-core.ts`) is its only guard reader.
- `run/gates` states that a current-schema case requires `assessment/DECISION.json` at `simulated` and later, and that H2 `adopt` checks `conditional_go` critical guards and fails closed on corrupt/non-object `DECISION.json`.
- `readJsonObject` already distinguishes `absent` from `corrupt`/`escaped`; the guard simply ignored the absent branch.
- Checked rejected: `R-023`, `R-025` (`pnpm openspec:rejected --domain run`); no route reopens.

## Goals / Non-Goals

- Goals:
  - One rule for "the brief is evidence": absent at a current-schema case past `simulated` is a refusal with the phase and schema in the message.
  - One reader for the conditions array that cannot dereference a non-object.
- Non-Goals:
  - Changing the guard policy (satisfied/`--override-guards`), the brief schema, or the legacy adoption path.
  - Making `adoptionGuardsOpen` a validator for every brief reader; `validateBrief` still owns brief shape.

## Decisions

1. **`requiresBrief` = `run_schema_version >= 9` and `PHASES.indexOf(phase) >= PHASES.indexOf('simulated')`**, evaluated in the ledger where the state is already read under the lock. It reuses the phase table rather than restating the order.
2. **An absent brief on a legacy/early case still adopts** (the boundary the card names): the guard is "no brief contract, no guard evidence to demand".
3. **`adoptionGuardsOpen` throws a named `Error` for a non-object element** (`instrument.validation.conditions must contain objects; element N is null`), so the CLI exits 2 with a readable cause instead of a `TypeError`. A thrown error is the fail-closed choice: filtering the element would silently drop a guard.
4. **The test drives the real CLI handler** (spec lane, no spawn) through three states: control (unsatisfied critical guard blocks), malformed (named error), absent (named error).

## Alternatives

- Treat an absent brief as an empty guard list but still record with a warning: rejected — it records a publication decision on a case the gate says is incomplete.
- Filter non-object conditions and continue: rejected — a malformed guard list must not shrink the guard set silently.
- Validate the whole brief before the guard read: rejected as duplicating `validateBrief` and changing which errors the adopt path reports; the guard needs one shape check, not a second validator.
- Promote to openspec/rejected/: no (`R-023` already owns the human-disposition route)

## Risks / Trade-offs

- A case whose brief was deleted after validation can no longer adopt until the brief is restored; that is the intended fail-closed direction, and the message names the file.
- The `PHASES` index comparison assumes the canonical order is the lifecycle order (it is declared that way in `state.ts`); a future non-linear phase would need an explicit predicate.

## Migration Plan

none: no artifact shape changes; a legacy run keeps its adoption path.

## Open Questions

none

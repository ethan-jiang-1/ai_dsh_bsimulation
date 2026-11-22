# Design

## Context

`validateAsk` guarded `recommended` with "if present, it must name a label or an
index". Presence was tested with `!== undefined && !== null`, so `""` entered the
guard and failed the label test. `readiness` maps any error to `not_ready` and names
the field as missing. The client already renders "no recommendation" when the value is
falsy, and the cockpit spec already describes that state. The defect is one predicate
disagreeing with the contract it renders.

## Goals / Non-Goals

- Goal: the validator accepts exactly the states the Brief can render, and still
  rejects a malformed recommendation.
- Non-goal: changing the copy, the render branch, or `ask.options`.

## Decisions

1. **Emptiness is absence.** `undefined`, `null`, and a whitespace-only string are
   one state: no recommendation. `text()` already trims for the label comparison, so
   "   " would otherwise fail as a label that does not exist.
2. **The label/index check stays for a real value.** A non-empty string must equal an
   option label; an integer must be an index. Nothing else changes.
3. **No readiness change.** Readiness reports what validation reports; fixing the
   predicate is the single fix, and adding a special case in `readiness` would be a
   second copy of the same rule.

## Alternatives

- **Teach readiness to ignore `ask.recommended` errors.** That would let an actually
  malformed recommendation render as "no recommendation" — a silent acceptance.
- **Make the renderer the only judge.** The brief is also read by `bsim brief --json`
  and the gates; an invalid document would then be accepted by the writer.

## Risks / Trade-offs

- A brief that once failed readiness now renders. That is the contract, and the
  change adds a regression for the malformed non-empty value so the acceptance did
  not widen.

## Migration Plan

none: stored briefs are unchanged; an existing `""` simply becomes readable.

## Open Questions

none.

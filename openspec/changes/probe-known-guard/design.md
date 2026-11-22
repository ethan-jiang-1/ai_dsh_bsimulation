# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-205 | a fixed check stays `known(..., 'BUG-xxx')`, or J17 asserts a 400 | the probe reports a fixed bug as known / a real regression would not FAIL | `tests/checks/gates/repo-gates.test.mjs` :: `docs-links gate flags a probe KNOWN row for an archived bug` |

## Context

`known()` was a temporary bucket while round 2 was open. The cards are archived;
the bucket now hides the fixed checks and points at dead ids. J17's condition was
written for the pre-fix route behavior (400); the W2 contract is 200 + errors.

## Goals / Non-Goals

Goals: fixed checks are real checks; J17 asserts the contract; a future KNOWN row
must name a live card (gate-enforced).

Non-goals: changing the probe's journeys, the projection, or the card states.

## Decisions

1. **Convert, do not delete.** Each `known` becomes a `check` with the same
   label/condition (J17's condition updated) so a regression FAILs instead of
   silently becoming known.
2. **The gate owns the pointer.** `docs-links` already owns card pointers; it now
   scans `probes/**/*.mjs` for `known(` ids and requires a live
   `_backlog/bugs/<id>-*.md`. A synthetic archived pointer is the test.
3. **`known()` stays.** A genuinely filed, still-open bug may use it; the gate
   keeps that honest.
4. **No product change.** `skip_specs: true`; the reviewer confirms the probe and
   gate only.

## Alternatives

- **Delete `known()` and the rows** (lost): a new live bug would have no way to
  record a known failure.
- **Have the probe read card states at runtime** (lost): the probe is not a gate
  and cannot fail closed; the static gate can.

## Risks / Trade-offs

- The gate's regex covers the current call shape (`known(result, label, ok,
  'BUG-NNN', detail)`); a future call with the id elsewhere would escape it — the
  failure mode is a missed pointer, not a false red.
- J17 now depends on the projection contract; a contract change updates the probe.

## Migration Plan

No migration; the probe's fixed checks pass on the current tree.

## Open Questions

none.

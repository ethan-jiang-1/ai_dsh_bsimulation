# Design

## Context

Plane: deterministic software plane. One CLI handler set (`scripts/bsim/commands/`),
one state authority (`src/lib/state.ts` `mutateState`), one audit writer
(`src/lib/ledger.ts` `appendCheckLog`).

- Checked rejected: run (R-019 single state writer, R-021 log-first publish). None forbids this repair.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-774 | `publish` on a blocked run | no `publish \| FAIL` row | `tests/lib/delivery/publish.spec.ts :: every publish refusal appends exactly one FAIL row` |
| BUG-768 | `decide` with a broken compass | ledger row survives the failure | pending |
| BUG-780 | `advance` with an unwritable `logs/checks.md` | phase committed, exit 2, no retry | pending |
| BUG-773 | `session` on a pack-mismatched case | state written anyway | pending |
| BUG-779 | `research plan` on a closed case | artifact rewritten | pending |
| BUG-765 | re-advance a closed candidates-route review | refused | pending |

## Goals / Non-Goals

- Goal: one commit skeleton, one pre-write guard, one audit row per outcome.
- Non-goal: new gates, audit format changes.

## Decisions

- **The audit row is part of the commit, not a follow-up**: `advance` currently mutates then appends; the append must happen inside the same failure boundary so a failed append leaves no transition.
- **Preconditions belong to the skeleton**: `session` and `research plan` each skip a guard their siblings run; the guard is one function, not a per-command obligation.
- **The same-phase branch compares the target**: `reviewRouteProblem` receives the current phase, so a re-entry to the phase it is already in can never satisfy a "must be validated" rule.
- 明确不做：no receipt signing, no new gate.

## Alternatives

- Wrap every handler in a retry: hides half-commits instead of preventing them.
- Promote to openspec/rejected/: no (local; the durable prohibition is R-019 and no new route was evaluated)

## Risks / Trade-offs

- A command that used to succeed after a partial failure now refuses; operators see an error instead of an inconsistent success. That is the repair.

## Migration Plan

none: no artifact format or spec identity moves.

## Open Questions

none

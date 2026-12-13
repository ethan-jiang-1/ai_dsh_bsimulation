# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-749 | `research_approve` confirmed at basis, then `bsim rerun` | the live ledger loses the approval while `research/plan.json` stays approved, so web egress denies and re-approval is refused | `tests/cli/commands.spec.ts :: bsim rerun keeps a confirmed research_approve row (or resets the plan to draft) so web egress stays consistent` |

## Context

- `rerun` rotates a fixed directory set and then re-creates the iteration's ledger; only `frame_run` was carried (BUG-737).
- `researchApprovalOf` reads the live ledger only; `research/plan.json` is not rotated and keeps `status: approved, approved_by: DEC-…`.
- `bsim research approve` accepts only a `draft` plan, so an inconsistent pair cannot be repaired in place.
- Checked rejected: `R-023`/`R-029` (HITL write surface, human approval ownership); no route reopens.

## Goals / Non-Goals

- Goals: the plan and the ledger agree after a rerun; the approval keeps working; a case without an approval is unchanged.
- Non-Goals: resetting the plan, changing the approval phase rules, or touching web egress.

## Decisions

1. **Carry the confirmed whole-case rows** (`frame_run`, `research_approve`) through `archivedDecisionLines` + `appendContained`, one type per pass, so the new ledger starts with the facts the case still relies on.
2. **Do not reset `research/plan.json`**: a reset would force a re-approval every iteration and lose the human's recorded decision; carrying the row keeps one source of truth (the ledger) and one plan state.
3. **The regression asserts agreement, not the mechanism**: either both say approved or neither does, so a future policy change (reset instead of carry) stays honest.

## Alternatives

- Reset the plan to `draft` on rerun: rejected — the human's approval is a whole-case decision, not an iteration one.
- Copy the whole ledger: rejected — the per-iteration ledger must be fresh (BUG-737's contract).
- Promote to openspec/rejected/: no (R-023/R-029 already own the HITL write surface and human approval ownership)

## Risks / Trade-offs

- A carried approval keeps web access open into the next iteration; that matches the plan file, which also survives, and the operator can still revoke by recording a new `research_approve` decision.

## Migration Plan

none: an already-rerun case stays inconsistent until the next rerun; the card and the gate both name it.

## Open Questions

none

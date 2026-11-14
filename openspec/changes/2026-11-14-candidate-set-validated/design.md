# Design

## Context

`candidate_selection --candidates C1,C2` records the H1-confirmed set in one
ledger row and sets `comparison_round: 1`; by design it does not set
`active_candidate` (that slot belongs to the one-member/legacy path). The plan
gate reads only `active_candidate`, so `advance --to validated` fails with "plan
gate needs an active candidate" even when every member has a current-round PEV-C
pass. The ledger's `candidate_disposition` guard similarly requires the active
slot unless H1 recorded `finalize`.

## Goals / Non-Goals

Goals: make the confirmed set the plan gate's subject; let a validated H2 name a
confirmed set member; prove the path end to end.

Non-goals: assigning an active slot to a multi-member set; changing per-member
PEV aggregation or the retry cap; a new state field.

## Decisions

1. **Set-aware plan gate.** `checkPlan` resolves its subjects from the confirmed
   set (`comparisonSet(runDir)`) when it is non-empty and the comparison round is
   open; otherwise it keeps the `active_candidate` path. Every subject is checked
   by the existing per-plan logic, and errors are prefixed with
   `candidates/<id>:`. The gate stays one gate in `phaseGates`.
2. **Set-member H2.** At `validated`, `appendDecision` accepts a candidate that
   is in the confirmed set even when `active_candidate` is null, and records that
   id. A candidate outside the set is still refused. The finalize path (no
   candidate at reviewed) is unchanged.
3. **No active-slot synthesis.** Keep `active_candidate` unset for a set: setting
   it would make the structure gate and `pendingHitl` describe one member as the
   run's chosen candidate, which is the false single-slot model this bug exposed.

## Alternatives

- **Set `active_candidate` to the first member** (rejected): it makes the
  structure gate and the H2 default silently pick a member, and hides the set
  from later readers.
- **Have the plan gate pass whenever a confirmed set exists** (rejected): it
  stops validating plan content for the members that can be adopted.
- **Add a separate per-member plan gate** (rejected): a second gate for the same
  question creates a second home for "is the plan complete", and `phaseGates`
  would have to choose between them.

## Risks / Trade-offs

- Error text for several members is longer; prefixing by member keeps it
  actionable. The first failure still names the gate (`plan`) in the advance log.
- A malformed ledger makes set resolution fail closed (the gate errors), which is
  the existing failure direction.
- The H2 change is limited to `decision_review`; quick/stress runs and the
  finalize path keep their current behavior.

## Migration Plan

No data migration or schema change. A run stuck at `candidates` becomes
advanceable once its members' plans pass; a run that already recorded an H2 at
reviewed is not rewritten (the direct H2 phase guard refuses new ones).

# Design

## Context

Change 1 added `frame/GOAL.md` with stable `SM-*`/`FC-*`/`DP-*` ids and the
`frame` gate. The Basis template/JSON still has only `source_ref`; the basis gate
checks role/use/readiness (v0–v2) and does not know the frame. The frame is the
authority for constraints and preferences, so a free-text Basis row could
contradict it.

## Goals / Non-Goals

Goals: a `frame_ref` on the Basis row; a v3+ constraint/decision-preference row
that resolves to a real `FC-*`/`DP-*`; a dangling ref fails; legacy runs keep the
old Basis rules.

Non-goals: a new gate, a new state field, a second digest/ledger, prose quality,
or a change to the H1/H2 route.

## Decisions

1. **Column:** add `frame_ref` to the `Basis Items` Markdown table and every
   `basis.json` item. The template shows the column; a v3+ item must have the
   key (it may be empty for most roles).
2. **Required for two roles:** `role: constraint` and
   `role: decision_preference` must have a non-empty `frame_ref` matching
   `^(FC|DP)-\d+$` that exists in the corresponding frame table. Other roles
   leave it empty; any non-empty value on any role must resolve, so a dangling
   ref never hides.
3. **Resolution:** read `frame/GOAL.md` `## Fixed constraints` and
   `## Decision preferences` tables and collect ids; `FC-*` must be a fixed
   constraint, `DP-*` a decision preference. A missing frame file is a failure
   for a v3+ run.
4. **Owner:** extend `checkBasis` with a version-conditional check; the basis
   gate is the existing owner. No new gate; the `simulated` set is unchanged.
   The digest is unchanged: the frame is an id reference, not a second Basis
   file.
5. **Version:** v3+ only; a v0–v2 run has no `frame_ref` requirement and keeps
   the old Basis rules. Both I3 changes define the same v3 contract; no extra
   bump.
6. **Test helper:** the Basis fixture writes the column and keeps the default
   row empty; the new test writes a constraint row with `FC-1`.

## Alternatives

- **Put the frame path in `source_ref`:** overloads the source ledger (I2
  resolves `source_ref` against `sources.json`) and makes one field mean two
  things. Rejected.
- **A new `binding` gate:** a separate `min_schema` gate would work, but the
  Basis gate already owns the rows; a conditional check avoids another gate and
  keeps the phase matrix smaller. Rejected.
- **A second frame digest/ledger:** the frame is already a human artifact with
  stable ids; a digest would add a second freeze without a consumer. Rejected.
- **Check all roles require a frame ref:** a `bp_number` row is a BP fact, not a
  frame preference; forcing a ref would invent a relationship. Rejected.

## Risks / Trade-offs

- Every Basis fixture gains a column; the helper is updated once and the default
  row leaves it empty.
- A v3 run created between the two changes lacks the column; both land before a
  real run, and the version is the same v3 contract (recorded in change 1).
- The check is structural: it resolves ids, not whether the constraint text
  matches the frame prose. H0 remains the quality review.
- A frame edit after `framed` is not caught by this check (the structure gate
  only requires the file); the frame gate at `framed` is the freeze point for the
  ids. A later material frame change is a new run.

## Migration Plan

New v3 runs get the column and the check. v0–v2 runs have no frame and skip it.
No migration; the Basis template and the test helper are the only writers that
gain the empty column.

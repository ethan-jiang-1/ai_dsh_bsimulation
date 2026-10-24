# Design

## Context

The identity and rerun requirements each carry one compatibility
sentence/scenario for runs without `run_schema_version`. OpenSpec will not let a
MODIFIED block drop an existing scenario, and it rejects REMOVED + ADDED of the
same requirement name. The current behavior must stay; the compatibility
behavior must leave `run-protocol`.

## Goals / Non-Goals

- Goal: keep the current identity/rerun text and scenarios, under current-only
  names, with no v7/v8/legacy clause.
- Goal: add the compatibility behavior to `legacy-runs` with the same meaning.
- Goal: keep the existing tests as the proof; no code change.
- Non-goal: the validated/research/v9 pairs.
- Non-goal: changing `bsim init` or `bsim rerun`.

## Decisions

1. **REMOVED old + ADDED current under a new name.** `A run carries a
   write-once identity record` becomes `A run's identity record is write-once`;
   `A rerun is a material iteration` becomes `A current run's rerun is a
   material iteration`. The old blocks are REMOVED with Reason/Migration; the
   new current blocks are ADDED with the same current text and scenarios minus
   the compatibility sentence/scenario. This is the only OpenSpec-legal way to
   drop a scenario without dropping the current behavior.
2. **Compatibility ADDED to `legacy-runs`.** The removed sentence/scenario
   becomes `A legacy run has no identity-record obligation` and
   `A legacy rerun fails and points to a new run`.
3. **Spec-trace follows the names.** The two current rows are renamed to the
   new current names with the same test proofs; the two new legacy rows use the
   same compatibility tests.
4. **No MODIFIED blocks in this change.** The old requirements are removed
   whole and the new current requirements are added whole; the archive never
   has to merge a scenario set.

## Alternatives

- **MODIFIED with the legacy scenario kept.** Rejected: the goal is to remove
  the clause; keeping it fails the card.
- **MODIFIED with the scenario dropped.** Rejected by `openspec validate`:
  "MODIFIED ... omits scenario(s) the current spec still has".
- **REMOVED + ADDED the same name.** Rejected by `openspec validate`:
  "Requirement present in both ADDED and REMOVED".
- **One change for all five mixed requirements.** Rejected: 10+ added/modified,
  far over the 4 envelope.

## Risks / Trade-offs

- **Requirement names change.** Mitigation: the current text/scenarios and the
  tests stay; the spec-trace rows move in the same archive commit; the
  requirement name is not a runtime identifier.
- **The old names disappear from the spec.** Mitigation: the REMOVED entries
  carry Reason/Migration to the new names; the archive keeps the history.
- **The two legacy requirements can be prose duplicates.** Mitigation: each
  names one behavior and one existing test.

## Migration Plan

1. Open the change with the REMOVED old blocks, the ADDED current names, and the
   two ADDED legacy requirements.
2. Land; `openspec validate --strict` green.
3. Archive; the current names replace the old names, and `legacy-runs` gains two
   requirements.
4. Rename the two spec-trace rows; add the two legacy rows; regenerate the index.
5. Repeat for `run-protocol-slim-gates` and `run-protocol-slim-brief`.

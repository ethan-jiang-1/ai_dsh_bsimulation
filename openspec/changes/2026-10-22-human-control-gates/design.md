# Design

## Context

`RUN.md` carries a partial scope (decision question, time horizon, owner, success
measures, non-goals) but nothing enforces it. `advance --to framed` has no gate;
`advance --to simulated` computes `basis_digest` without a human row;
`review_route` exists in the ledger but no gate requires it. `frame_run`,
`review_route`, and the candidate types accept any `--option`. The live runs
predate a frame and are legacy.

## Goals / Non-Goals

Goals: a durable H0 frame; a human confirmation before `framed`; a Basis
authorization bound to the current digest before `simulated`; a human review
route before `closed`/`candidates`; finite options and phase rules; a v3 run
contract with legacy skip.

Non-goals: the `frame_ref` Basis column (change 2), candidate options (I4), the
rerun command (I8), a frame digest, a second phase graph, or a new state field.

## Decisions

1. **Frame carrier:** `frame/GOAL.md` is the authority; `RUN.md` keeps the
   decision question and links to the frame. Sections: objective, intended
   outcome, success measures (`SM-*`), fixed constraints (`FC-*`), decision
   preferences (`DP-*`), decision owner, non-goals, risk posture. A table row is
   required for `SM-*` and `FC-*`; an empty or placeholder value fails.
2. **H0:** `frame_run` at `intake` with `confirm|revise|stop`; `advance --to
   framed` requires the latest `confirm` and a filled frame. `revise`/`stop` do
   not advance.
3. **Authorization:** `basis_authorize` at `basis` with `approve|revise|stop`;
   `approve` requires `--digest <64-hex>` recorded as `basis_digest=<hex>` in the
   note. The `authorize` gate at `simulated` compares it to the current
   `basisDigest` (which includes the source ledger). A changed Basis needs a new
   row.
4. **Review route:** `review_route` at `reviewed` with `finalize|candidates|stop`.
   The `review` gate requires a non-`stop` row at `reviewed`; the advance target
   check requires `finalize` for a close (or `candidates` for a decision review
   that closes after validation) and `candidates` only for `decision_review`.
   `stop` stays at `reviewed`.
5. **Options:** the three types have finite options and fixed phases; an unknown
   option or wrong phase fails without a row. `--digest` is rejected for a type
   other than `basis_authorize` and for a non-`approve` option.
6. **Gates and version:** `frame`, `authorize`, and `review` are real gates with
   `min_schema: 3`; `PHASE_GATES` puts `frame` at `framed`, `authorize` at
   `simulated`, `review` at `candidates`/`closed`. `RUN_SCHEMA_VERSION = 3`; a
   legacy run skips them, never PASS. The structure gate conditionally requires
   `frame/GOAL.md` for v3+ so a deletion is caught.
7. **No frame digest:** the stable `SM-*`/`FC-*`/`DP-*` ids are the reference;
   the Basis authorization binds the Basis digest. A second digest is premature.

## Alternatives

- **Extend `RUN.md` instead of `frame/GOAL.md`:** duplicates the frame and gives
  Basis rows only a prose heading as a reference. Rejected.
- **Merge the Basis authorization into H0:** H0 happens before the Basis exists;
  the authorization would bind a digest the human has not seen. Rejected.
- **A second phase graph/state field:** the existing phases + decisions are
  enough; a graph would add combinations without a second consumer. Rejected.
- **Put the digest in a second column:** the note column already carries it and
  one parser is enough; a column change is a wider template edit. Rejected.
- **Trust the agent to record the route:** the card exists because a prose route
  was not enough; the gate is the enforcement. Rejected.

## Risks / Trade-offs

- Existing CLI fixtures need a frame/authorize/review seed; the test helper adds
  it for happy-path advances, while the new negative tests call `bsim` directly.
- A v3 run created between the two changes lacks `frame_ref` until change 2; no
  real run is created in that window. The two changes land sequentially.
- `basis_digest` is computed at authorization and again at `simulated`; a ledger
  or Basis edit in between fails, which is the intended freeze.
- The frame is prose for objective/outcome/owner; the gate checks presence and
  ids, not quality. H0 is human-reviewed.

## Migration Plan

New runs are v3. v0–v2 runs have no frame and skip the new gates; the old gates
still decide their advances. No migration; a run that needs the frame starts a
new run. Change 2 adds the `frame_ref` column and its check; it does not bump the
version again because both changes define the same v3 contract and land before a
real run.

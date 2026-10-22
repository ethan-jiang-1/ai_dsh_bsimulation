# Design

## Context

`state.iteration` is 0 and dead. ASSESSMENT/CANDIDATE/PEV files have no source
iteration or digest. The PEV gate scans every candidate lane, so an unselected
lane can satisfy or block. `appendDecision` accepts free-text options and does
not validate a candidate id. The live runs are legacy; a v4 run should be
current-only.

## Goals / Non-Goals

Goals: every evidence artifact names the iteration and digest it used; the gates
compare them; PEV follows `active_candidate`; candidate options are finite and
name a real candidate; no candidate state file.

Non-goals: rerun (I8), candidate content (I7), D-ID status (I5), a second
context digest, a candidate state machine.

## Decisions

1. **Headers:** `ASSESSMENT.md` and `candidates/C*/PLAN.md` carry
   `- source_iteration:` and `- source_basis_digest:`; PEV-A PLAN/VALIDATE carry
   the same; PEV-C PLAN/VALIDATE carry `- source_iteration:` and
   `- plan_digest:`.
2. **Digest source:** `source_basis_digest` is the frozen `state.basis_digest`
   (I3 authorizes it); `plan_digest` is SHA-256 of the active candidate
   `PLAN.md` (`planDigest` in `digest.mjs`). A changed PLAN needs a new PEV-C
   iteration.
3. **Assessment gate:** for v4+, ASSESSMENT's iteration equals
   `state.iteration` and its digest equals `state.basis_digest`; a mismatch names
   both.
4. **PEV selection:** the gate always checks `pev/a`; for candidates it checks
   only `candidates/<active_candidate>/pev/c`. A non-active lane is reported as
   `superseded` and ignored. At `candidates` with no active candidate, the gate
   fails “select a candidate first”. The `decision_review` candidate-lane
   requirement uses the active lane.
5. **PEV headers:** for v4+, the newest PEV-A iteration's PLAN/VALIDATE carry
   the current iteration/basis digest; the active PEV-C iteration carries the
   current iteration and the current `plan_digest`. A mismatch fails.
6. **Candidate PLAN:** for v4+, the active candidate PLAN carries the current
   iteration/basis digest; a stale one fails the PEV gate.
7. **Options:** `candidate_selection` is `select|build_alternatives|revise` at
   `reviewed`; `candidate_disposition` is `adopt|revise|alternative|reject` at
   `reviewed|validated`. A `--candidate` must be a `candidates/<id>/` directory;
   `select` requires one. A `decision_review` disposition applies to
   `state.active_candidate` (a provided id must equal it); a non-candidate run
   records `none` (a `quick_review`/`stress_test` has no candidate at H2).
8. **Version:** v4; v0–v3 skips the header/selection checks; the old gate rules
   still run.
9. **No candidate state:** `active_candidate` + the directory is enough; a state
   machine is only justified when two candidates share a parent and are revised
   independently.

## Alternatives

- **A single context digest for all artifacts:** adds a digest computation and a
  second freeze without a consumer; the Basis digest and plan digest are the two
  real sources. Rejected.
- **Check every candidate lane:** the current bug; an unselected lane is not
  evidence. Rejected.
- **A candidate state file:** more state without a second consumer. Rejected.
- **Free-text options with a post-hoc check:** a typo must fail before a row,
  not create a row the gate later misreads. Rejected.

## Risks / Trade-offs

- Test fixtures seed evidence before the digest exists; a helper syncs headers
  before the gated advance. The real Lead writes them after simulation.
- A candidate plan is created before selection in the lifecycle fixture; the
  fixture must create it first because selection validates the directory. This
  mirrors the product (“select a candidate that exists”).
- The active lane is a single id; a run with two active candidates is impossible
  by construction, which is the intended simplification.
- A legacy run cannot use the v4 checks; starting a new run is the migration.

## Migration Plan

New runs are v4. v0–v3 runs keep the old PEV/assessment rules and skip the new
headers/selection. No migration; a run that needs the current binding starts a
new run.

# Design

## Context

`cli.mjs` chooses exactly one gate per target phase: `simulated→basis`,
`reviewed→assessment`, `validated→pev`, `closed→final`. `structure`, `panel`,
and the PEV-A lane are checker functions that an operator can call manually but
no transition consults. `appendDecision` writes `owner=user, status=confirmed`
for every caller. The run-protocol spec already says PEV-A runs for
`stress_test` and `decision_review`, so the missing piece is enforcement, not a
new product rule.

A fresh `stress_test` reproduced the hole: `advance` through `closed` succeeded
with zero panel verdicts and zero PEV iterations, while
`bsim check --gate full` on the same bundle listed `panel`, `pev`, and `trace`
failures. `tests/cli.test.mjs` encoded the bypass as the happy path.

## Goals / Non-Goals

- Goal: a transition runs the gates its run type promises, as a set, and names
  the failed ones.
- Goal: a gate failure leaves `state.json` untouched.
- Goal: an operator-supplied decision cannot masquerade as a human review.
- Non-goal: enforcing `trace`/`present` at `closed` (needs log-event fixtures;
  separate change).
- Non-goal: `--force`, decision-type validation, or changing `bsim check`.

## Decisions

1. **The matrix lives in `check.mjs`.** `phaseGates(runType, target)` returns the
   gate names; `runGates(runDir, gates)` evaluates them and prefixes each error
   with its gate. The CLI enforces the result and owns no policy. This makes the
   matrix unit-testable without spawning a process.
2. **Run-type matrix.** `reviewed` = `structure` + `assessment`, plus `panel` +
   `pev` for `stress_test`/`decision_review`. `closed` = `structure` + `final`,
   plus the same `panel` + `pev` re-check for those run types. `validated` =
   `structure` + `pev`. `simulated` = `basis`. `quick_review` stays permissive by
   design (its roster has no panel or PEV lane).
3. **No `--force`.** A blocked run is fixed, reclassified, or stopped. A force
   flag would recreate the bypass with extra steps.
4. **PEV-A is re-checked at close.** Re-running `panel` + `pev` at `closed` not
   only guards the reviewed→closed route; it also catches runs that reached
   `reviewed` before this change (for example `runs/acme-ai-cost`, whose
   newest PEV-A verdict is `fail`) and any later edit that regresses a verdict.
   A `decision_review` still passes `pev` at `validated` on the way through
   `candidates`; the close check is the backstop.
5. **Provenance is a label, not authentication.** `--owner human|operator`
   defaults to `human` and writes `user`/`operator` into the existing `owner`
   column. A local CLI cannot prove who typed the flag; it can stop the ledger
   from asserting a human review that never happened.
6. **The decisions file is no longer titled “Human decisions”.** It records
   human and operator entries; the owner column carries the distinction.

## Alternatives

- **Use `--gate full` at close**: rejected. `full` includes `trace` and `panel`,
  so every `quick_review` would fail, and a single aggregate hides which gate
  failed.
- **Require `trace`/`present` at close now**: deferred. The session log already
  emits `deliverables/presented`, but enforcing it needs a keyless fixture and a
  separate requirement; doing both here would make one change span two
  acceptance models.
- **Make `--owner` required**: rejected. It breaks every existing script and
  makes the common human path noisy; `human` is the safe default because the CLI
  is normally driven by a human checkpoint.
- **Validate `--type`**: out of scope; it is a separate decision about the
  ledger’s closed vocabulary.

## Risks / Trade-offs

- A `stress_test` that previously advanced on an assessment alone now stops.
  That is the intended correction; the error names `panel` and `pev` and the run
  manual tells the Lead to produce them.
- `validated` now also requires `structure`, which can surface a pre-existing
  missing file at a later phase. The bundle was already required to pass
  structure at `reviewed`, so this is a re-check, not a new burden.
- The `owner` column already exists in every run; no migration is needed.

## Migration Plan

No data migration. Existing runs keep their rows. A run already past `reviewed`
is re-checked at `closed` (non-quick types), so a stale or regressed PEV-A
cannot close. The template title changes for new runs only.

## MODIFIED Requirements

### Requirement: Current cases author DECISION.json as the sole brief source

Current runs (`run_schema_version >= 9`) SHALL author `assessment/DECISION.json` as the sole brief source, with optional v13 machine-link fields (`gaps[].basis_ref`, `change[].metric_id|scenario_id|strategy_id|formula_ref`). `against.dissent[]`/`red_team[]` items SHALL be objects; empty `ask.recommended` is legal (>=2 options). `bsim brief --sync-facts` syncs objective ledger facts preserving judgments; `--write` renders only the marked region.

#### Scenario: Valid DECISION.json renders idempotently while malformed against rows or legacy runs fail

- **WHEN** `bsim brief --write` runs on a valid brief (including empty `ask.recommended`) versus `against.dissent: [null]`, an invalid `ask.recommended`, a missing region marker, or a `v8` run
- **THEN** valid briefs replace only the marked region idempotently, while invalid rows, missing markers, or legacy runs fail without modifying files

#### Scenario: bsim brief --sync-facts syncs objective facts atomically while preserving human judgments

- **WHEN** `bsim brief --sync-facts` runs on an open `v9+` run with missing critical Basis gaps, opposing panelists, computed scenario values, or deferred PEV findings versus a `v8`, `closed`, or symlinked `DECISION.json`
- **THEN** open runs atomically populate objective fields without overwriting `call`/`criteria`/`ask`/`crux`, while disallowed runs fail closed

### Requirement: The brief carries the required depth by run type

`DECISION.json` SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance` with depth by run type (`quick_review` MAY use `not_declared`; `stress_test` adds a falsifier/verification step; `decision_review` adds refs/verified `formula_ref`/owner+route, kill criteria, and review date). Any `crux[].formula_ref` or `change[].formula_ref` SHALL resolve in the shared formula registry; `gaps[].basis_ref`, if present, SHALL match `B-*`.

#### Scenario: Run-type depth validates quick_review through decision_review

- **WHEN** a `decision_review` brief omits the review date, leaves a crux without `refs`, registered `verified` `formula_ref`, or `owner+route`, or cites an unregistered `formula_ref` (such as `cf.hallucinated.v99`)
- **THEN** `bsim check --gate brief` fails naming the missing or unregistered field, while a `verified` crux citing a registered `formula_ref` (e.g. `cf.min_cash.v1` or `calc.runway.v1`) passes consistently across `quick_review`, `stress_test`, and `decision_review`

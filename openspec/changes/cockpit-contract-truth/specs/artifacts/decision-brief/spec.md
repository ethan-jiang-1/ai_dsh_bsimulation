# Spec Delta

## MODIFIED Requirements

### Requirement: Current cases author DECISION.json as the sole brief source

Current runs (`run_schema_version >= 9`) SHALL author `assessment/DECISION.json` as the sole brief source, with optional v13 machine-link fields (`gaps[].basis_ref`, `change[].metric_id|scenario_id|strategy_id|formula_ref`). `against.dissent[]`/`red_team[]` items SHALL be objects; empty `ask.recommended` is legal (>=2 options). `bsim brief --sync-facts` syncs objective ledger facts preserving judgments; `--write` renders only the marked region. Legacy brief aliases normalize in memory only.

#### Scenario: Valid DECISION.json renders idempotently while malformed against rows or legacy runs fail

- **WHEN** `bsim brief --write` runs on a valid brief (including empty `ask.recommended`) versus `against.dissent: [null]`, an invalid `ask.recommended`, a missing region marker, or a `v8` run
- **THEN** valid briefs replace only the marked region idempotently, while invalid rows, missing markers, or legacy runs fail without modifying files

#### Scenario: bsim brief --sync-facts syncs objective facts atomically while preserving human judgments

- **WHEN** `bsim brief --sync-facts` runs on an open `v9+` run with missing critical Basis gaps, opposing panelists, computed scenario values, or deferred PEV findings versus a `v8`, `closed`, or symlinked `DECISION.json`
- **THEN** open runs atomically populate objective fields without overwriting `call`/`criteria`/`ask`/`crux`, while disallowed runs fail closed

#### Scenario: Legacy brief aliases are read in memory and never written back

- **WHEN** a `v7..v12` brief carries legacy `against.dissent[].dissent`, `against.red_team[].criterion`, or an integer `ask.recommended`, versus a `v13+` brief whose row is malformed
- **THEN** the one validated-brief parser reads the legacy aliases without rewriting `assessment/DECISION.json` or its digest, while the malformed `v13+` row still fails naming its field

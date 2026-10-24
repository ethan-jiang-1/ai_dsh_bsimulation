# Spec Delta

## REMOVED Requirements

### Requirement: A run carries a write-once identity record

**Reason**: The mixed requirement is replaced by `A run's identity record is write-once`; the legacy exception moves to `legacy-runs`.

**Migration**: Current behavior unchanged; read the ADDED current requirement in this change and the legacy requirement in `legacy-runs`.

### Requirement: A rerun is a material iteration

**Reason**: The mixed requirement is replaced by `A current run's rerun is a material iteration`; the legacy rerun scenario moves to `legacy-runs`.

**Migration**: Current behavior unchanged; read the ADDED current requirement in this change and the legacy requirement in `legacy-runs`.

## ADDED Requirements

### Requirement: A run's identity record is write-once

`bsim init` SHALL write `RUN_RECORD.md` once with `run_id`, `run_schema_version`, `created_with`, `created_at`, `run_type`, and `bp_sha256`. `bsim` SHALL NOT rewrite it. The structure gate SHALL fail when the record disagrees with `state.json`.

#### Scenario: A new run has a matching record

- **WHEN** `bsim init` creates a run
- **THEN** `RUN_RECORD.md` has the six identity fields and the structure gate passes

#### Scenario: The record disagrees with state

- **WHEN** `RUN_RECORD.md` names a different `run_id` or `bp_sha256`
- **THEN** the structure gate fails and names the field


### Requirement: A current run's rerun is a material iteration

For a v4+ run at `simulated|reviewed|validated`, `bsim rerun` SHALL move `assessment/`, `candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`, and `deliverables/` to `history/iter-<old>/`, restore the templates, increment `iteration`, return to `basis`, and clear `basis_digest`, `active_candidate`, and `active_decision`. It SHALL keep `input/`, `basis/`, and the record, and SHALL NOT write a second state store.

#### Scenario: A rerun after simulation

- **WHEN** a v4+ run at `simulated` reruns
- **THEN** the phase is `basis`, the iteration is incremented, and the old evidence is under `history/iter-<old>/`


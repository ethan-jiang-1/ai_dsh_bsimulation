# legacy-runs Specification

## Purpose
Keep the v7/v8 compatibility contract for runs created before the current gate set: the legacy gate skip, the v7 reference gate, and the v8 structure gate. This capability exists so `run-protocol` states only the current protocol.

## Requirements

### Requirement: Legacy runs keep their contract

A run without `run_schema_version` SHALL be evaluated only by gates whose `min_schema` is not above its version. A skipped gate SHALL be reported as `legacy: skipped <gate> (requires vN)` and SHALL NOT count as PASS. `bsim advance` SHALL use the applicable gate set. No migration SHALL rewrite an existing run.

#### Scenario: A newer gate on a legacy run

- **WHEN** `bsim check --gate record` runs on a run without `run_schema_version`
- **THEN** it prints `LEGACY`, not `PASS`, and the structure gate still runs its old checks

#### Scenario: The advance set is filtered

- **WHEN** a legacy run requests an advance whose target includes a newer gate
- **THEN** the newer gate is not evaluated and the old gates decide the transition

#### Scenario: A new run is not legacy

- **WHEN** a run has `run_schema_version: 1`
- **THEN** the record gate is evaluated normally

### Requirement: The reference move keeps the v7 gate

The reference move SHALL keep the v7 structure gate. A v7 run's root `NODES.md`, `method-library.md`, and `question-patterns.md` SHALL remain present; a new run SHALL get the root shims and the `reference/` files; no v7 run SHALL be rewritten or migrated.

#### Scenario: A v7 case

- **WHEN** a v7 case is checked with the structure gate
- **THEN** the gate still passes against its existing root files

#### Scenario: A new case

- **WHEN** `bsim init` creates a new case
- **THEN** it has the root shims and `reference/PHASES.md`
- **AND** the v7 structure gate still passes

### Requirement: The v8 structure gate follows the current phase

The v8 `structure` gate SHALL require the real outputs at or before the case's current phase, with run-type exceptions, and SHALL keep its state/record/freeze/FINAL checks. A missing current-phase artifact SHALL fail. A blank artifact at a required path SHALL still fail its own content gate. A v7 case SHALL keep the old 19-file list.

#### Scenario: A fresh v8 intake

- **WHEN** the structure gate runs at v8 `intake`
- **THEN** it passes without a Basis, scenario, assessment, or panel artifact

#### Scenario: A simulated long run

- **WHEN** a `stress_test` or `decision_review` reaches the `simulated` phase
- **THEN** structure requires the scenario, assessment, panel, and PEV-A set
- **AND** a missing one names it

#### Scenario: A quick review

- **WHEN** a `quick_review` reaches `reviewed`
- **THEN** structure does not require panel/PEV/candidates
- **AND** the assessment/scenario gates still apply

#### Scenario: A blank artifact

- **WHEN** a required Basis file exists but is blank
- **THEN** structure may see the path but the `basis` content gate fails

# Spec Delta

## ADDED Requirements

### Requirement: A legacy run has no identity-record obligation

A run without `run_schema_version` SHALL be legacy and SHALL NOT be required to have a `RUN_RECORD.md`.

#### Scenario: A legacy run has no record

- **WHEN** `state.json` has no `run_schema_version` and `RUN_RECORD.md` is absent
- **THEN** the structure gate does not require the record

### Requirement: A legacy rerun fails and points to a new run

A run without `run_schema_version` SHALL NOT rerun; `bsim rerun` SHALL fail and point to a new run.

#### Scenario: A legacy run reruns

- **WHEN** a run without `run_schema_version` requests a rerun
- **THEN** it fails and points to a new run

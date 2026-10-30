# Spec Delta

## MODIFIED Requirements

### Requirement: Legacy runs keep their contract

A run without `run_schema_version` SHALL be evaluated only by gates whose `min_schema` is not above its version. A skipped gate SHALL be reported as `legacy: skipped <gate> (requires vN)` and SHALL NOT count as PASS. `bsim advance` SHALL use the applicable gate set. No migration SHALL rewrite an existing run. For every schema, absence of an explicit latest `frame_run confirm` SHALL leave the question H0-pending and SHALL block advancement to `framed`; a non-placeholder question alone SHALL NOT establish human confirmation.

#### Scenario: A newer gate on a legacy run

- **WHEN** `bsim check --gate record` runs on a run without `run_schema_version`
- **THEN** it prints `LEGACY`, not `PASS`, and the structure gate still runs its old checks

#### Scenario: The advance set is filtered

- **WHEN** a legacy run requests an advance whose target includes a newer gate
- **THEN** the newer gate is not evaluated and the old gates decide the transition, subject to the all-schema explicit-H0-confirm boundary

#### Scenario: A new run is not legacy

- **WHEN** a run has `run_schema_version: 1`
- **THEN** the record gate is evaluated normally

#### Scenario: A legacy question has no H0 confirmation

- **WHEN** a legacy run has a non-placeholder `RUN.md## Decision question` but no `frame_run confirm` row
- **THEN** it remains H0-pending and `advance --to framed` fails without migrating or rewriting the run

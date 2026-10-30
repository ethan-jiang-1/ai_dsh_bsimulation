# legacy-runs Specification

## Purpose
Keep the v7/v8 compatibility contract for runs created before the current gate set: the legacy gate skip, the v7 reference gate, and the v8 structure gate. This capability exists so `run-protocol` states only the current protocol.

## Requirements

### Requirement: Legacy runs keep their contract

A run without `run_schema_version` SHALL be evaluated only by gates whose `min_schema` is not above its version; a skipped gate SHALL be reported as `legacy: skipped <gate> (requires vN)` and SHALL NOT count as PASS. No migration SHALL rewrite an existing run. For every schema, a missing latest `frame_run confirm` SHALL keep the question H0-pending and SHALL block advancement to `framed`.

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

### Requirement: A v8 case starts without later-phase artifacts

`bsim init` for a v8 case SHALL create the L0 files, the intake `frame/GOAL.md`,
the run-wide ledgers, and the scaffolds. It SHALL NOT create a later-phase real artifact: `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json`, `scenarios/SCENARIOS.md`, `scenarios/model.json`, `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `panel/RUBRIC.md`, `panel/brief.md`, or a blank `research/` file. The agent SHALL write each real artifact from its phase skill.

#### Scenario: A fresh v8 case

- **WHEN** `bsim init` creates a v8 case
- **THEN** the later-phase real artifacts are absent
- **AND** the L0 files, scaffolds, and run-wide ledgers are present

#### Scenario: A v7 case

- **WHEN** a v7 case is initialized or checked
- **THEN** its old 19-file structure gate and frame behavior are unchanged

### Requirement: The v8 frame carries the H0 question

The v8 `frame` gate SHALL fail when `RUN.md` `## Decision question` is missing or still the init placeholder. A v7 case SHALL keep its old frame behavior.

#### Scenario: A pending v8 question

- **WHEN** a v8 case reaches `framed` with `(H0 pending)`
- **THEN** the frame gate fails and names the question

#### Scenario: A written v8 question

- **WHEN** H0 writes the exact question and records `frame_run confirm`
- **THEN** the frame gate passes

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

### Requirement: A legacy run keeps the pre-v7 validated gate set

A run without `run_schema_version` SHALL keep the pre-v7 `validated` gate set: `structure` and `pev`, without `plan`.

#### Scenario: A legacy validated advance

- **WHEN** a legacy `decision_review` at `candidates` requests `validated`
- **THEN** `plan` is not required and the old gate set decides

### Requirement: A legacy run delegates research

A run without `run_schema_version` SHALL delegate public research to its own workflow; the v2+ approved-plan guard SHALL NOT apply.

#### Scenario: A legacy run delegates

- **WHEN** a legacy run calls `web_fetch`
- **THEN** the v2+ plan guard does not apply and the legacy workflow decides

### Requirement: A v7 case keeps the 19-file structure gate

A v7 case SHALL keep the 19-file structure gate.

#### Scenario: A v7 case

- **WHEN** a v7 case is checked with the structure gate
- **THEN** the gate still uses the 19-file list

### Requirement: A v8 case keeps its pre-v9 structure set

A v8 case SHALL keep its current structure set and shall not require the v9 brief.

#### Scenario: A v8 structure set

- **WHEN** a v8 case is checked at its current phase
- **THEN** its structure set is unchanged and no `DECISION.json` is required

### Requirement: A v8 case keeps its pre-v9 FINAL

A v8 case SHALL keep its twelve-section FINAL and shall not require `## Decision brief`.

#### Scenario: A v8 FINAL

- **WHEN** a v8 run has its twelve-section FINAL and no `DECISION.json`
- **THEN** the v8 final gate passes unchanged

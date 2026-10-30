## REMOVED Requirements

### Requirement: The reference move keeps the v7 gate

## ADDED Requirements

### Requirement: A v7 case keeps its root shims

A v7 case SHALL keep its root `NODES.md`, `method-library.md`, and `question-patterns.md`; a new run SHALL get the root shims and the `reference/` files; no v7 run SHALL be rewritten or migrated. The v7 structure gate SHALL keep passing against its existing root files.

#### Scenario: A v7 case

- **WHEN** a v7 case is checked with the structure gate
- **THEN** the gate still passes against its existing root files

#### Scenario: A new case

- **WHEN** `bsim init` creates a new case
- **THEN** it has the root shims and `reference/PHASES.md`
- **AND** the v7 structure gate still passes

## MODIFIED Requirements

### Requirement: The v8 structure gate follows the current phase

The v8 `structure` gate SHALL require the real outputs at or before the case's current phase, with run-type exceptions, and SHALL keep its state/record/freeze/FINAL checks. A missing current-phase artifact SHALL fail. A blank artifact at a required path SHALL still fail its own content gate.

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

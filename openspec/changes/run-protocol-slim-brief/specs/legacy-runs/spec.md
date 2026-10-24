# Spec Delta

## ADDED Requirements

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

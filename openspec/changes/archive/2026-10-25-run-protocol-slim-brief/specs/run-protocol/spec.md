# Spec Delta

## REMOVED Requirements

### Requirement: A v9 case requires the decision brief

**Reason**: The mixed requirement is replaced by `A case at the current schema requires the decision brief`; the v7/v8 clauses move to `legacy-runs`.

**Migration**: Current v9 behavior unchanged; the v7/v8 compatibility is in `legacy-runs`.

## ADDED Requirements

### Requirement: A case at the current schema requires the decision brief

A v9 case SHALL require `assessment/DECISION.json` at the same phase set as ASSESSMENT (`simulated` and later), and the v9 final gate SHALL require `## Decision brief`. New runs SHALL use `run_schema_version: 9`.

#### Scenario: A v9 simulated case

- **WHEN** a v9 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A v9 reviewed advance

- **WHEN** a v9 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded


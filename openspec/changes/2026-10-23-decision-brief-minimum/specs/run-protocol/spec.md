# run-protocol Delta

## ADDED Requirements

### Requirement: A v9 case requires the decision brief

A v9 case SHALL require `assessment/DECISION.json` at the same phase set as ASSESSMENT (`simulated` and later), and the v9 final gate SHALL require `## Decision brief`. New runs SHALL use `run_schema_version: 9`; v7 SHALL keep the 19-file structure gate; v8 SHALL keep its current structure set and twelve-section FINAL.

#### Scenario: A v9 simulated case

- **WHEN** a v9 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A v9 reviewed advance

- **WHEN** a v9 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded

#### Scenario: A v8 case

- **WHEN** a v8 run has its current structure set and FINAL, with no `DECISION.json`
- **THEN** the v8 gates pass unchanged

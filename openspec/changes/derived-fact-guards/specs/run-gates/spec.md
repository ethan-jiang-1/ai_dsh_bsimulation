# Spec Delta — run-gates

## MODIFIED Requirements

### Requirement: A current-schema case requires the decision brief

A case at the current schema SHALL require `assessment/DECISION.json` at the same
phase set as ASSESSMENT (`simulated` and later), and the final gate SHALL require
`## Decision brief`. New runs SHALL use the current `run_schema_version` (v11). A
brief that exists but cannot be parsed, or does not parse to an object, SHALL
fail as unreadable, not as missing.

#### Scenario: A current-schema simulated case

- **WHEN** a v11 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A current-schema reviewed advance

- **WHEN** a v11 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded

#### Scenario: A supported older schema

- **WHEN** a v10 run reaches `simulated` without the brief
- **THEN** the same brief requirement applies, because v10 is inside the supported range

#### Scenario: An unreadable brief is not missing

- **WHEN** a v10 case's `assessment/DECISION.json` parses to `null` (or another
  non-object) and `bsim check --gate brief` runs
- **THEN** the gate fails naming the brief as unreadable and does not report it
  as missing

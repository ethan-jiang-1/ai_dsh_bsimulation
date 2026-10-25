# Spec Delta

## ADDED Requirements

### Requirement: The current validated phase requires the candidate plan gate

For a `decision_review`, the `validated` phase SHALL require `plan` in addition to `structure` and `pev`. A `quick_review`/`stress_test` SHALL report `plan` as not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

### Requirement: A case at the current schema requires the decision brief

A v9 case SHALL require `assessment/DECISION.json` at the same phase set as ASSESSMENT (`simulated` and later), and the v9 final gate SHALL require `## Decision brief`. New runs SHALL use `run_schema_version: 9`.

#### Scenario: A v9 simulated case

- **WHEN** a v9 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A v9 reviewed advance

- **WHEN** a v9 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded


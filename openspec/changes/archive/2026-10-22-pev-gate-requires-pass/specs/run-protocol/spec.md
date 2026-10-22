## ADDED Requirements

### Requirement: PEV gate requires a passing verdict

The PEV gate SHALL fail unless the newest iteration's `VALIDATE.md` contains
`validation_verdict: pass`. A missing or non-pass value SHALL NOT advance the
run.

#### Scenario: Failed PEV validation

- **WHEN** the newest `VALIDATE.md` contains `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and `bsim advance` does not proceed

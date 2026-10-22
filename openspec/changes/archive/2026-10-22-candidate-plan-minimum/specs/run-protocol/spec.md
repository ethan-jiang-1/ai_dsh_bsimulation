## ADDED Requirements

### Requirement: The validated phase requires the candidate plan gate

For a v7+ decision_review, the `validated` phase SHALL require `plan` in addition to `structure` and `pev`. A `quick_review`/`stress_test` SHALL report `plan` as not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set; a legacy run SHALL keep the old set.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

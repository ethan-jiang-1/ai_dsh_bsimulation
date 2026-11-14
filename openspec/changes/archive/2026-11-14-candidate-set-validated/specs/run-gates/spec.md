# Spec Delta — run-gates

## MODIFIED Requirements

### Requirement: The current validated phase requires the candidate plan gate

For a `decision_review`, the `validated` phase SHALL require `plan` in addition
to `structure` and `pev`. A `quick_review`/`stress_test` SHALL report `plan` as
not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set. When
the H1 answer confirms a comparison set, the plan gate SHALL validate every
confirmed member's `candidates/<id>/PLAN.md` at its recorded level and SHALL
name the member on failure; it SHALL NOT require a single active candidate. A set
member without a plan SHALL fail the gate.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A confirmed multi-member set

- **WHEN** a decision_review has a confirmed C1/C2 comparison set, a current-round passing PEV-C lane for each member, and a valid plan for each member
- **THEN** `bsim advance --to validated` passes and H2 names one confirmed member

#### Scenario: A set member without a plan

- **WHEN** one confirmed set member has no `PLAN.md`
- **THEN** the plan gate fails naming that member

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

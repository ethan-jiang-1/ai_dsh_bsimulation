## MODIFIED Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario and at least one
alternative when uncertainty is decision-relevant. Each scenario SHALL name an
observable trigger and a human decision owner.

#### Scenario: Only one scenario is relevant

- **WHEN** the plan has no decision-relevant alternative
- **THEN** the base row states why, and the trigger and owner are still present

#### Scenario: A filled driver tree and matrix pass

- **WHEN** every driver has a formula and a `B-*` reference, and the matrix has a
  base plus one alternative, each with a trigger and a human owner
- **THEN** `bsim check --gate scenario` passes

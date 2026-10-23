# scenario-model Delta

## ADDED Requirements

### Requirement: The calculator includes a human-efficiency formula

The closed deterministic calculator SHALL register `calc.human_efficiency.v1` with parameters `revenue` and `headcount`, unit `CNY/person`, and zero decimals; it SHALL compute `revenue / headcount` and reject missing, extra, or non-numeric parameters like every other formula. The registry SHALL remain closed; no arbitrary expression is evaluated.

#### Scenario: A CNY human efficiency

- **WHEN** a scenario calls `calc.human_efficiency.v1` with revenue 200000000 and headcount 800
- **THEN** the output is 250000 `CNY/person`

#### Scenario: A non-numeric input

- **WHEN** the formula receives a missing, extra, or non-numeric parameter
- **THEN** it fails with a named parameter error, not a zero or Infinity

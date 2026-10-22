## MODIFIED Requirements

### Requirement: Basis rows declare role, use, and readiness

Each `B-*` row SHALL declare a role, a value kind, a materiality, a use mode, a
status, and a revisit route. `missing` or `conflicting` rows SHALL NOT support a
settled conclusion.

#### Scenario: Decision-critical gap

- **WHEN** a `decision_critical` row is `missing`
- **THEN** its route is `human_now` or `hard_stop` and the assessment discloses it

#### Scenario: A filled Basis passes

- **WHEN** every `B-*` row has a role, a status, a use mode, and a non-empty
  `source_ref`
- **THEN** `bsim check --gate basis` passes and the run may advance to `simulated`

## MODIFIED Requirements

### Requirement: Derived metrics are computed, not narrated

Numeric outputs SHALL come from a deterministic calculator (when one exists) or
an explicit formula, and SHALL be recorded as `derived_metric` rows with
`formula_ref` and `input_basis_refs`. The model SHALL NOT invent a number in
prose.

#### Scenario: A number has no source

- **WHEN** a scenario output has no formula or Basis input
- **THEN** the scenario gate fails

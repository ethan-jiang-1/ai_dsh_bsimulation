# scenario-model Specification

## Purpose

Define the deterministic driver tree and scenario table, separate from the
Basis ledger.

## Requirements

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

### Requirement: Derived metrics are computed, not narrated

Numeric outputs SHALL come from a deterministic calculator (when one exists) or
an explicit formula, and SHALL be recorded as `derived_metric` rows with
`formula_ref` and `input_basis_refs`. The model SHALL NOT invent a number in
prose.

#### Scenario: A number has no source

- **WHEN** a scenario output has no formula or Basis input
- **THEN** the scenario gate fails

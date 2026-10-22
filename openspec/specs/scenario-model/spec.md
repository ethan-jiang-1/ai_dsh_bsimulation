# scenario-model Specification

## Purpose

Define the deterministic driver tree and scenario table, separate from the
Basis ledger.

## Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario. Without a
decision-relevant alternative, the base row SHALL carry a non-empty
`no_alternative_reason`; otherwise at least one alternative SHALL be present.
Each scenario SHALL name an observable trigger and a human decision owner.

#### Scenario: Only one scenario is relevant

- **WHEN** the base row carries a `no_alternative_reason`, a trigger, and a
  human owner
- **THEN** `bsim check --gate scenario` passes without an alternative

#### Scenario: A base-only matrix has no reason

- **WHEN** the matrix has only a base row and its `no_alternative_reason` is
  empty or the column is absent
- **THEN** the scenario gate fails naming the reason

#### Scenario: A filled driver tree and matrix pass

- **WHEN** every driver has a formula and a `B-*` reference, and the matrix has a
  base plus one alternative, each with a trigger and a human owner
- **THEN** `bsim check --gate scenario` passes

### Requirement: Derived metrics are computed, not narrated

Numeric outputs SHALL come from a deterministic calculator (when one exists) or
an explicit formula, and SHALL be recorded in the `## Derived Metrics` table
with `metric_id`, `formula`, `input_basis_refs`, and `output`. Every row SHALL
name a formula and at least one `B-*`; the model SHALL NOT invent a number in
prose.

#### Scenario: A valid derived-metric table passes

- **WHEN** every Derived Metrics row has a formula and at least one `B-*` input
- **THEN** the scenario gate passes

#### Scenario: A number has no source

- **WHEN** the table is missing, a row has no formula, or a row has no `B-*`
  input
- **THEN** the scenario gate fails naming the table or row

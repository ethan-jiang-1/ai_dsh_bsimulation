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

### Requirement: Derived metrics use a registered formula

For a v6+ run, every `## Derived Metrics` row SHALL name a `formula_ref` in the closed registry and a matching entry in `scenarios/model.json` with `inputs` mapping each parameter to a `B-*`. The scenario gate SHALL compute the value from the numeric Basis values and SHALL compare the JSON and Markdown output and the declared unit; an unknown ref, missing/non-numeric input, or mismatch SHALL fail.

#### Scenario: A valid derived metric

- **WHEN** M1 uses `calc.runway.v1` with numeric `B-*` inputs and matching outputs
- **THEN** the scenario gate passes

#### Scenario: An unknown formula

- **WHEN** a row names `calc.nope.v1`
- **THEN** the scenario gate fails naming the ref

#### Scenario: A narrated output

- **WHEN** the Markdown output differs from the computed value
- **THEN** the scenario gate fails naming both values

#### Scenario: A legacy run

- **WHEN** a v0–v5 run uses only a formula string and no `model.json` entry
- **THEN** the old Derived Metrics check applies

### Requirement: The calculator includes a human-efficiency formula

The closed deterministic calculator SHALL register `calc.human_efficiency.v1` with parameters `revenue` and `headcount`, unit `CNY/person`, and zero decimals; it SHALL compute `revenue / headcount` and reject missing, extra, or non-numeric parameters like every other formula. The registry SHALL remain closed; no arbitrary expression is evaluated.

#### Scenario: A CNY human efficiency

- **WHEN** a scenario calls `calc.human_efficiency.v1` with revenue 200000000 and headcount 800
- **THEN** the output is 250000 `CNY/person`

#### Scenario: A non-numeric input

- **WHEN** the formula receives a missing, extra, or non-numeric parameter
- **THEN** it fails with a named parameter error, not a zero or Infinity

### Requirement: Non-SaaS cases may explicitly disclose when closed derived formulas do not apply

When none of the closed `calc.*` formulas matches a case's unit or model, `checkScenario` and `bsim calc` SHALL accept an empty `## Derived Metrics` table only if `scenarios/model.json` sets `derived: []` with a non-empty, non-placeholder `derived_not_applicable_reason` AND `## Derived Metrics` in `SCENARIOS.md` includes a non-placeholder disclosure line. Any declared derived row SHALL still undergo strict `computeMetric` verification.

#### Scenario: Disclosed non-applicable derived metrics pass while placeholders fail

- **WHEN** a CNY industrial case sets `derived: []`, sets a substantive `derived_not_applicable_reason`, and explains why under `## Derived Metrics` in `SCENARIOS.md`
- **THEN** `bsim calc` exits `0` and `runGate(runDir, 'scenario')` returns `{ ok: true }`
- **AND** omitting the explanation, using a placeholder (`TBD`/`N/A`), or keeping `derived` non-empty without table rows fails `checkScenario`

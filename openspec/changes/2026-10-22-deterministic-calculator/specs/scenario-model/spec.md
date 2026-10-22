## ADDED Requirements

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

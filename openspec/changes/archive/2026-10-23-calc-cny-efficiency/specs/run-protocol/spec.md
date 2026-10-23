# run-protocol Delta

## ADDED Requirements

### Requirement: bsim calc reads only numeric basis values

`bsim calc` SHALL skip non-numeric `basis.json` values (rules, statements, gaps) and SHALL fail only when a derived metric's named input is missing or non-numeric. It SHALL NOT require every `B-*` value to be a number.

#### Scenario: A rule row

- **WHEN** the Basis has a non-numeric rule or statement row
- **THEN** the command still computes the derived metrics from the numeric rows

#### Scenario: A missing derived input

- **WHEN** a derived metric's named input is missing or non-numeric
- **THEN** the command fails with a named input error, not a silent zero

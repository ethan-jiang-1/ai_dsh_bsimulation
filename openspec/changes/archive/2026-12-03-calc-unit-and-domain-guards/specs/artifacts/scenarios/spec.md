## MODIFIED Requirements

### Requirement: Deterministic calculator validates numeric Basis inputs

`bsim calc` and the scenario gate SHALL extract numeric `B-*` values from `basis/basis.json`, reject non-numeric, missing/extra, or non-finite values, enforce physical sign domains (`cash >= 0`, `monthly_burn > 0`, `customers > 0`/`>= 0`, `spend >= 0`, `revenue >= 0`, `headcount > 0`, `0 <= margin <= 1`, `lifetime_months >= 0`), and fail closed when declared input `unit` values mix currencies/scales or pass unscaled foreign/scaled units to fixed-currency formulas.

#### Scenario: Non-numeric or missing Basis inputs fail with named parameter errors

- **WHEN** `bsim calc` runs against a `basis.json` containing rules/gaps or receives `null`, `""`, `true`, `[]`, or missing parameters
- **THEN** qualitative items are skipped safely during extraction and invalid formula parameters fail with explicit parameter diagnostics

#### Scenario: Mixed currencies, non-physical signs, or scaled precision-collapsing units fail closed

- **WHEN** `calc.runway.v1` receives `EUR` cash with `JPY/month` burn or negative `cash` and negative `monthly_burn`, or `calc.human_efficiency.v1` receives `M EUR` or `万元` revenue
- **THEN** both `bsim calc` and `bsim check --gate scenario` fail closed naming the currency/scale mismatch or invalid parameter domain

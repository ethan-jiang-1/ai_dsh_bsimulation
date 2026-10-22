## MODIFIED Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and a filled `panel/brief.md` before any
panelist produces a verdict. The brief SHALL freeze the Basis and scenario
inputs; every `- <label>:` field it declares SHALL carry a value. The brief SHALL
name at least one `B-*` Basis input and one scenario input (`S-*`, or
base/upside/downside). The panel gate SHALL fail on a brief field with an empty
value, and on a brief that names neither a Basis nor a scenario input.

#### Scenario: Panel starts without a rubric

- **WHEN** a verdict exists but `panel/RUBRIC.md` is absent
- **THEN** the panel gate fails

#### Scenario: Untouched scaffold brief

- **WHEN** `panel/brief.md` is the init scaffold with an empty `- Run:` or
  `- Decision question:` line
- **THEN** `bsim check --gate panel` fails naming the unfilled field

#### Scenario: Brief does not name frozen inputs

- **WHEN** `panel/brief.md` has filled labels but no `B-*` Basis reference or no
  scenario reference
- **THEN** the panel gate fails naming the missing frozen input

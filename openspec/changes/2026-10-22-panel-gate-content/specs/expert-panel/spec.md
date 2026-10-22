# expert-panel Specification

## MODIFIED Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and a filled `panel/brief.md` before any
panelist produces a verdict. The brief SHALL freeze the Basis and scenario
inputs; every `- <label>:` field it declares SHALL carry a value. The panel
gate SHALL fail on a brief field with an empty value.

#### Scenario: Panel starts without a rubric

- **WHEN** a verdict exists but `panel/RUBRIC.md` is absent
- **THEN** the panel gate fails

#### Scenario: Untouched scaffold brief

- **WHEN** `panel/brief.md` is the init scaffold with an empty `- Run:` or
  `- Decision question:` line
- **THEN** `bsim check --gate panel` fails naming the unfilled field

### Requirement: Verdicts are independent and structured

Each panelist SHALL write exactly one `panel/verdicts/<lens>.json` with verdict,
confidence, top strengths, top risks, must-answer questions, kill criteria, and
Basis references. A panelist SHALL NOT read another verdict. The panel gate
SHALL fail when `verdict` is empty, `confidence` is not a finite number, or
`top_strengths`, `top_risks`, `must_answer`, or `basis_refs` is an empty array.
`kill_criteria` SHALL be present but MAY be empty — a lens that finds no kill
criterion is not required to invent one.

#### Scenario: Fewer than three verdicts

- **WHEN** a panel gate runs with fewer than three verdicts
- **THEN** the gate fails and the Lead discloses the missing lens

#### Scenario: Three structured verdicts pass

- **WHEN** `panel/RUBRIC.md`, a filled `panel/brief.md`, and `panel/PANEL.md`
  exist and three verdict files carry every required key with non-empty
  judgment and evidence fields
- **THEN** `bsim check --gate panel` passes

#### Scenario: Content-free verdict

- **WHEN** a verdict file has every key but `top_strengths` is `[]` and
  `basis_refs` is `[]`
- **THEN** `bsim check --gate panel` fails naming the file and the empty field

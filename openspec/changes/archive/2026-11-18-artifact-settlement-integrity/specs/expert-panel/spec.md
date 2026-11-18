## MODIFIED Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and a filled `panel/brief.md` before any panelist
produces a verdict. The brief SHALL freeze the Basis and scenario inputs; every
`- <label>:` field SHALL carry a value, and its `- Run:` SHALL be the run's `run_id`. The
brief SHALL name at least one `B-*` Basis input and one scenario input (`S-*`, or
base/upside/downside). The panel gate SHALL fail on an empty field, a brief bound to another
run, and a brief naming neither input.

#### Scenario: Panel starts without a rubric

- **WHEN** a verdict exists but `panel/RUBRIC.md` is absent
- **THEN** the panel gate fails

#### Scenario: Untouched scaffold brief

- **WHEN** `panel/brief.md` has an empty `- Run:` or `- Decision question:` line
- **THEN** `bsim check --gate panel` fails naming the unfilled field

#### Scenario: Brief does not name frozen inputs

- **WHEN** `panel/brief.md` has filled labels but no `B-*` Basis reference or no
  scenario reference
- **THEN** the panel gate fails naming the missing frozen input

#### Scenario: Brief bound to another run

- **WHEN** `panel/brief.md`'s `- Run:` value differs from `state.json`'s `run_id`
- **THEN** the panel gate fails naming the run binding

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered questions. It
SHALL NOT average verdicts into a single score or hide a disagreement: when the verdicts
are not unanimous, the consensus line SHALL say mixed/split and the dissent line SHALL name
someone. The report SHALL carry one labelled section for each of the four (`## Consensus`,
`## Dissent`, `## Conditions`, `## Unanswered`) with at least one non-placeholder line; the
four labels are the authoring contract the panel gate reads.

#### Scenario: Strong opposition

- **WHEN** any verdict is `strong_oppose`
- **THEN** the H1 card offers collect-more-evidence, rerun-with-changed-assumption, or proceed-with-conditions

#### Scenario: A labelled chair report

- **WHEN** the chair writes a `PANEL.md` with the four labelled sections and
  content in each
- **THEN** `bsim check --gate panel` passes

#### Scenario: A missing section

- **WHEN** one of the four labelled sections is absent, empty, or a placeholder
- **THEN** `bsim check --gate panel` fails naming the section

#### Scenario: The skill states the contract

- **WHEN** the `simulate` skill is read
- **THEN** it names the four sections the chair must write

#### Scenario: A consensus that contradicts the verdicts

- **WHEN** the verdicts agree on `conditional` and the chair writes `approve`, or the
  verdicts differ and the chair writes a single verdict with `none` dissent
- **THEN** `bsim check --gate panel` fails naming the chair line

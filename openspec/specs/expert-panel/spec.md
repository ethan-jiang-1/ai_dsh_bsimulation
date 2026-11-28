# expert-panel Specification

## Purpose

Define an independent expert panel whose verdicts are evidence, not votes.

## Requirements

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

### Requirement: Verdicts are independent and structured

Each panelist SHALL write exactly one `panel/verdicts/<lens>.json` with verdict,
confidence, top strengths, top risks, must-answer questions, kill criteria, and
Basis references. A panelist SHALL NOT read another verdict. The panel gate
SHALL reject a verdict whose judgment or evidence content is blank;
`kill_criteria` MAY be empty.

#### Scenario: Fewer than three verdicts

- **WHEN** a panel gate runs with fewer than three verdicts
- **THEN** the gate fails and the Lead discloses the missing lens

#### Scenario: Three structured verdicts pass

- **WHEN** `panel/RUBRIC.md`, a filled `panel/brief.md`, and `panel/PANEL.md`
  exist and three verdict files carry every required key with non-empty
  judgment and evidence fields
- **THEN** `bsim check --gate panel` passes

#### Scenario: Content-free verdict

- **WHEN** a verdict file has every key but an evidence field is an empty
  array, or `verdict` is an empty string, or `confidence` is not a finite
  number
- **THEN** `bsim check --gate panel` fails naming the file and the blank field

#### Scenario: No kill criterion found

- **WHEN** a verdict's `kill_criteria` is an empty array and every other
  field carries content
- **THEN** `bsim check --gate panel` passes; a lens is not required to invent
  a kill criterion

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered questions without averaging or hiding disagreement. When verdicts are not unanimous, consensus SHALL indicate split opinion (English or Chinese) and dissent SHALL name substantive disagreement; each labelled section SHALL carry a non-placeholder line.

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

#### Scenario: Chinese split consensus and dissent agreement

- **WHEN** verdicts differ on a `language: zh` run and `PANEL.md` writes Chinese split consensus with substantive dissent
- **THEN** `bsim check --gate panel` passes
- **AND** writing Chinese false unanimity (`全票一致通过`) or empty dissent (`无`/`无分歧`) still fails

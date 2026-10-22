# expert-panel Specification

## Purpose

Define an independent expert panel whose verdicts are evidence, not votes.

## Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and `panel/brief.md` before any panelist
produces a verdict. The brief SHALL freeze the Basis and scenario inputs.

#### Scenario: Panel starts without a rubric

- **WHEN** a verdict exists but `panel/RUBRIC.md` is absent
- **THEN** the panel gate fails

### Requirement: Verdicts are independent and structured

Each panelist SHALL write exactly one `panel/verdicts/<lens>.json` with verdict,
confidence, top strengths, top risks, must-answer questions, kill criteria, and
Basis references. A panelist SHALL NOT read another verdict.

#### Scenario: Fewer than three verdicts

- **WHEN** a panel gate runs with fewer than three verdicts
- **THEN** the gate fails and the Lead discloses the missing lens

#### Scenario: Three structured verdicts pass

- **WHEN** `panel/RUBRIC.md`, `panel/brief.md`, and `panel/PANEL.md` exist and
  three verdict files carry every required key
- **THEN** `bsim check --gate panel` passes

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered
questions. It SHALL NOT average verdicts into a single score or hide a
disagreement.

#### Scenario: Strong opposition

- **WHEN** any verdict is `strong_oppose`
- **THEN** the H1 card offers collect-more-evidence, rerun-with-changed-assumption, or proceed-with-conditions

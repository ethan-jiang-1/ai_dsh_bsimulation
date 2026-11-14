# Spec Delta — expert-panel

## MODIFIED Requirements

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered
questions. It SHALL NOT average verdicts into a single score or hide a
disagreement. The report SHALL carry one labelled section for each of the four
(`## Consensus`, `## Dissent`, `## Conditions`, `## Unanswered`) with at least
one non-placeholder line; the four labels are the authoring contract the panel
gate reads.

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

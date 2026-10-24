# Spec Delta

## ADDED Requirements

### Requirement: A v8 case starts without later-phase artifacts

`bsim init` for a v8 case SHALL create the L0 files, the intake `frame/GOAL.md`,
the run-wide ledgers, and the scaffolds. It SHALL NOT create a later-phase real artifact: `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json`, `scenarios/SCENARIOS.md`, `scenarios/model.json`, `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `panel/RUBRIC.md`, `panel/brief.md`, or a blank `research/` file. The agent SHALL write each real artifact from its phase skill.

#### Scenario: A fresh v8 case

- **WHEN** `bsim init` creates a v8 case
- **THEN** the later-phase real artifacts are absent
- **AND** the L0 files, scaffolds, and run-wide ledgers are present

#### Scenario: A v7 case

- **WHEN** a v7 case is initialized or checked
- **THEN** its old 19-file structure gate and frame behavior are unchanged

### Requirement: The v8 frame carries the H0 question

The v8 `frame` gate SHALL fail when `RUN.md` `## Decision question` is missing or still the init placeholder. A v7 case SHALL keep its old frame behavior.

#### Scenario: A pending v8 question

- **WHEN** a v8 case reaches `framed` with `(H0 pending)`
- **THEN** the frame gate fails and names the question

#### Scenario: A written v8 question

- **WHEN** H0 writes the exact question and records `frame_run confirm`
- **THEN** the frame gate passes

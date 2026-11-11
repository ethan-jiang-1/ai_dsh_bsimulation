# Spec Delta — run-protocol

## RENAMED Requirements

- FROM: `### Requirement: User-facing run output is Chinese with English identifiers`
- TO: `### Requirement: User-facing run output follows the case language`

## MODIFIED Requirements

### Requirement: User-facing run output follows the case language

The Lead, Analyst, Critic, Panelist, and Validator SHALL write user-facing prose
in the case's delivery language (`zh` or `en`; a case without `language` is
`zh`) and SHALL keep identifiers, enums, file names, and code in English. A
brief, a verdict rationale, a crux reason, or a gap impact SHALL NOT be emitted
in a language other than the case language.

#### Scenario: A manager reads a panel verdict

- **WHEN** a panelist writes `panel/verdicts/<lens>.json` for a `zh` case
- **THEN** its `rationale` and `dissent_note` prose is Chinese
- **AND** its `verdict` enum stays English

#### Scenario: A manager reads an English panel verdict

- **WHEN** a panelist writes `panel/verdicts/<lens>.json` for an `en` case
- **THEN** its `rationale` and `dissent_note` prose is English
- **AND** its `verdict` enum stays English

#### Scenario: An English paragraph survives

- **WHEN** the read-through finds a user-facing paragraph not in the case
  language
- **THEN** the preset rule or the communication reference is corrected before
  the change lands

## ADDED Requirements

### Requirement: A case records its delivery language

`state.json` SHALL carry `language` (`zh` or `en`) for a case created at v10 or
later. `bsim init --language` SHALL set it, defaulting to `zh`; a case without
the field SHALL read as `zh`. `CURRENT.md` SHALL show the effective language.
The field SHALL NOT change `run_schema_version` or trigger migration.

#### Scenario: Default init

- **WHEN** `bsim init` runs without `--language`
- **THEN** `state.json` carries `language: "zh"` and `CURRENT.md` carries
  `- language: zh`

#### Scenario: English init

- **WHEN** `bsim init --language en` runs
- **THEN** `state.json` carries `language: "en"` and `CURRENT.md` carries
  `- language: en`

#### Scenario: Invalid language

- **WHEN** `bsim init --language fr` runs
- **THEN** it fails before creating a run directory or writing state

#### Scenario: A legacy case

- **WHEN** a v10 `state.json` has no `language`
- **THEN** it remains readable, the effective language is `zh`, and no state file
  is rewritten

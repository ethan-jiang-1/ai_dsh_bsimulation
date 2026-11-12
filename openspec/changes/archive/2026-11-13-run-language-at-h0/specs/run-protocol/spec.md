# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: A case records its delivery language

`state.json` SHALL carry `language` (`zh` or `en`) for a case created at v10 or
later. An explicit `bsim init --language <zh|en>` SHALL set it and SHALL win
over every recorded value. Without the flag, `bsim init` SHALL resolve the
delivery language from the interface locale the client records in the
workspace's `runs/_run-settings.json` `locale` field, and SHALL fall back to `zh`
only when no locale is recorded. The resolved provenance (`explicit`, `settings`,
or `default`) SHALL be recorded in the run's `logs/checks.md`; the CLI SHALL
warn when it takes the `default` branch. A case without the field SHALL read as
`zh`. `CURRENT.md` SHALL show the effective language. The field SHALL NOT change
`run_schema_version` or trigger migration.

#### Scenario: Default init

- **WHEN** `bsim init` runs without `--language` and the workspace records no
  interface locale
- **THEN** `state.json` carries `language: "zh"`, `CURRENT.md` carries
  `- language: zh`, `logs/checks.md` records `language_source=default`, and the
  CLI warns that the language fell back

#### Scenario: English init

- **WHEN** `bsim init --language en` runs
- **THEN** `state.json` carries `language: "en"` and `CURRENT.md` carries
  `- language: en`

#### Scenario: Init follows the interface locale

- **WHEN** the workspace settings record `locale: en` and `bsim init` runs
  without `--language`
- **THEN** `state.json` carries `language: "en"`, `CURRENT.md` carries
  `- language: en`, and `logs/checks.md` records `language_source=settings`

#### Scenario: The explicit flag wins

- **WHEN** the workspace settings record `locale: en` and `bsim init --language
  zh` runs
- **THEN** `state.json` carries `language: "zh"` and `logs/checks.md` records
  `language_source=explicit`

#### Scenario: Invalid language

- **WHEN** `bsim init --language fr` runs
- **THEN** it fails before creating a run directory or writing state

#### Scenario: A legacy case

- **WHEN** a v10 `state.json` has no `language`
- **THEN** it remains readable, the effective language is `zh`, and no state file
  is rewritten

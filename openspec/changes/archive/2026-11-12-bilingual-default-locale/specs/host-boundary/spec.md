# Spec Delta — host-boundary

## RENAMED Requirements

- FROM: `### Requirement: A dedicated bsim setup defaults the GUI to Chinese`
- TO: `### Requirement: The bundle defaults the GUI to Chinese`

## MODIFIED Requirements

### Requirement: The bundle defaults the GUI to Chinese

The BizSim bundle SHALL set `locale.preference: zh` as the composition base
through DSH's public `locale` config entry. A profile patch, a user Settings
preference, or a CLI patch SHALL win over that base. The pack SHALL NOT call
`setLocale` and SHALL NOT write a user settings document or profile patch.
English SHALL remain selectable.

#### Scenario: A fresh profile

- **WHEN** a web profile installs the pack and has no locale preference
- **THEN** the GUI opens with `lang=zh-CN` and Chinese shell/cockpit copy

#### Scenario: A user prefers English

- **WHEN** the user selects English in Settings
- **THEN** the GUI opens in English on the next load and the bundle does not
  override it

#### Scenario: A shared profile

- **WHEN** the profile patch sets `locale.preference: en`
- **THEN** the effective config stays `en` and the install writes no profile row

#### Scenario: No forced locale

- **WHEN** the client bundle applies
- **THEN** it does not call `setLocale`; the locale service owns the preference

#### Scenario: A shared profile without a preference

- **WHEN** the pack is installed into a profile with no locale preference
- **THEN** the effective base is `zh`; the user can switch in Settings

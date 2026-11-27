# host-boundary Specification Delta

## MODIFIED Requirements

### Requirement: The bundle defaults the GUI to Chinese

The BizSim bundle SHALL set `locale.preference: zh` as the composition base
through DSH's public `locale` config entry, guarded against
`@deepseek-ai/dsh-client-locale`'s `Config` schema so `preference` remains its
sole field. A profile patch, user Settings preference, or CLI patch SHALL win
over that base; the pack SHALL NOT call `setLocale` or write user/profile
files, and English SHALL remain selectable.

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

#### Scenario: Upstream locale Config schema matches the bundle row keys

- **WHEN** `@deepseek-ai/dsh-client-locale` exports its `Config` schema
- **THEN** its declared keys equal `['preference']`, matching the keys supplied by `cordis.patch.yml`

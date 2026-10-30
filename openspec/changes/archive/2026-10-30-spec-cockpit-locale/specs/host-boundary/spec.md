## REMOVED Requirements

### Requirement: The BizSim bundle defaults the GUI to Chinese

## ADDED Requirements

### Requirement: A dedicated bsim setup defaults the GUI to Chinese

The BizSim bundle SHALL NOT set a global locale or default preset. A dedicated
`bsim setup` SHALL add `locale.preference: zh` and `agent-preset-registry.default:
lead` through the public entries when the profile has not set them; a shared
setup SHALL leave the profile's existing locale and default preset unchanged.
The pack SHALL NOT call `setLocale` from plugin code, and English SHALL remain
selectable.

#### Scenario: A fresh profile

- **WHEN** a dedicated setup composes a profile without a locale entry
- **THEN** the GUI opens with `lang=zh-CN` and Chinese shell/cockpit copy

#### Scenario: A user prefers English

- **WHEN** the profile patch sets `locale.preference: en`
- **THEN** the GUI opens in English and setup does not override it

#### Scenario: No forced locale

- **WHEN** the client bundle applies
- **THEN** it does not call `setLocale`; the locale service owns the preference

#### Scenario: A shared profile

- **WHEN** the pack is installed into a profile with another bundle or user patch
- **THEN** the effective locale and default preset remain whatever the profile
  already had

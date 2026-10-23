# host-boundary Delta

## ADDED Requirements

### Requirement: The BizSim bundle defaults the GUI to Chinese

The BizSim bundle SHALL set `locale.preference: zh` through the public `locale` config entry (`id: locale`, package `@deepseek-ai/dsh-client-locale`). The pack SHALL NOT call `setLocale` from plugin code; a profile/user locale preference SHALL override the bundle default, and English SHALL remain selectable.

#### Scenario: A fresh profile

- **WHEN** the BizSim bundle is composed without a profile locale entry
- **THEN** the GUI opens with `lang=zh-CN` and Chinese shell/cockpit copy

#### Scenario: A user prefers English

- **WHEN** the profile patch sets `locale.preference: en`
- **THEN** the GUI opens in English and the bundle default does not override it

#### Scenario: No forced locale

- **WHEN** the client bundle applies
- **THEN** it does not call `setLocale`; the locale service owns the preference

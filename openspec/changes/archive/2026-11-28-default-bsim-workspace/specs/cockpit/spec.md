## ADDED Requirements

### Requirement: Cockpit enables settings in default-bsim-workspace and offers one-click switch from DSH default-workspace

`<Documents>/deepseek-harness/default-bsim-workspace` SHALL NOT match `dsh-default-workspace`: `/bizsim/run-settings` SHALL read and write `runs/_run-settings.json` and persist interface `locale` handoff normally. When on DSH's generic `default-workspace` or when `Cases` is empty, the Cockpit SHALL render a bilingual one-click action calling `POST /bizsim/workspace/default` to open `default-bsim-workspace`, while keeping generic `default-workspace` neutral.

#### Scenario: default-bsim-workspace supports run settings and locale handoff

- **WHEN** the active session workspace is `<Documents>/deepseek-harness/default-bsim-workspace` and the active interface locale is `en`
- **THEN** `GET /bizsim/run-settings` returns `200` with settings (not `code: 'dsh-default-workspace'`), `POST /bizsim/run-settings` writes `runs/_run-settings.json` with `locale: 'en'`, and `SettingsEntry` shows `Settings · Auto`

#### Scenario: Generic default-workspace stays neutral and offers one-click switch to default-bsim-workspace

- **WHEN** `SettingsTab` renders on `<Documents>/deepseek-harness/default-workspace` (`unavailable: 'dsh-default-workspace'`) or `Cases` renders with zero cases
- **THEN** `SettingsEntry` remains neutral without `Unavailable`, and the surface renders a localized button that posts `POST /bizsim/workspace/default` and opens the returned `default-bsim-workspace`

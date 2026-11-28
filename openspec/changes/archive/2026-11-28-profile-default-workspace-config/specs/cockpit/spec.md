## ADDED Requirements

### Requirement: Cockpit switch actions reflect the profile-configured default workspace name

Cockpit `SettingsTab` (on `dsh-default-workspace`) and `Cases` empty state SHALL read `defaultWorkspaceName` from `GET /bizsim/workspace` (defaulting to `default-bsim-workspace`) and render bilingual switch button copy (`使用 {name}` / `Use {name}`) invoking `POST /bizsim/workspace/default`.

#### Scenario: Custom profile default workspace name renders on Cockpit switch button

- **WHEN** `GET /bizsim/workspace` answers `{ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' }` and `SettingsTab` renders on DSH generic `default-workspace`
- **THEN** the switch button displays `Use acme-bsim-workspace` in `en` (and `使用 acme-bsim-workspace` in `zh`) and posts `POST /bizsim/workspace/default` on activation

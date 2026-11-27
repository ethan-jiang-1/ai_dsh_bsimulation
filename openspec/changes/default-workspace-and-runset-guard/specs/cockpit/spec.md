## MODIFIED Requirements

### Requirement: DSH internal default workspace does not surface a run-settings read failure

When `GET /bizsim/run-settings` is queried with DSH's default workspace under `<home>/workspaces/` or `<Documents>/deepseek-harness/default-workspace`, it SHALL return `200` with `{ settings: null, code: 'dsh-default-workspace' }`, and `qualifiesAsRunSet` SHALL ignore dot-prefixed hidden directories like `.desk/state.json`. Writes under DSH home remain refused and `SettingsEntry` renders neutrally.

#### Scenario: Internal default workspace stays neutral while corrupt external settings stay unreadable

- **WHEN** the active session workspace is `<DSH_HOME>/workspaces/default`
- **THEN** `GET /bizsim/run-settings` answers `200` with `code: 'dsh-default-workspace'`, `POST /bizsim/run-settings` answers `400`, and `SettingsEntry` displays `Settings` / `设置` without `Unavailable` / `未读取`
- **AND** a corrupt `_run-settings.json` in an external project workspace still answers `500` and renders the unreadable badge

#### Scenario: Documents default-workspace stays neutral even with hidden .desk state

- **WHEN** the active session workspace is `<Documents>/deepseek-harness/default-workspace` containing `.desk/state.json`
- **THEN** `GET /bizsim/run-settings` answers `200` with `code: 'dsh-default-workspace'`, `qualifiesAsRunSet` returns `false` for a hidden-only dir, and `SettingsEntry` displays `Settings` / `设置` without `Unavailable` / `未读取`

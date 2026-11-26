# Delta for cockpit

## ADDED Requirements

### Requirement: DSH internal default workspace does not surface a run-settings read failure

When `GET /bizsim/run-settings` is queried with DSH's internal default workspace under `<home>/workspaces/`, the route SHALL return `200` with `{ settings: null, code: 'dsh-default-workspace' }` without creating files, `POST /bizsim/run-settings` SHALL continue refusing writes under the DSH home, and the client `SettingsEntry` SHALL render its neutral base label rather than the unreadable-settings badge.

#### Scenario: Internal default workspace stays neutral while corrupt external settings stay unreadable

- **WHEN** the active session workspace is `<DSH_HOME>/workspaces/default`
- **THEN** `GET /bizsim/run-settings` answers `200` with `code: 'dsh-default-workspace'`, `POST /bizsim/run-settings` answers `400`, and `SettingsEntry` displays `Settings` / `设置` without `Unavailable` / `未读取`
- **AND** a corrupt `_run-settings.json` in an external project workspace still answers `500` and renders the unreadable badge

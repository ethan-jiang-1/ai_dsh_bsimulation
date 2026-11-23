## ADDED Requirements

### Requirement: Cockpit surface tabs tolerate null settings and null readiness without crashing

`SettingsTab` SHALL render an explicit unavailable state instead of dereferencing `settings` when `view.loading` is false, `view.error` is null, and `view.settings` is null, and `ProcessTab` SHALL guard `p.readiness` before reading `p.readiness.state`.

#### Scenario: Null settings and null readiness render without TypeError

- **WHEN** `SettingsTab` receives `{ loading: false, error: null, settings: null }` or `ProcessTab` receives a projection whose `readiness` is `null`
- **THEN** neither component throws `TypeError` during render
- **AND** normal non-null settings and readiness states continue to render identically

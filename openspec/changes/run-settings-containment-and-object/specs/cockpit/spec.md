## ADDED Requirements

### Requirement: Workspace run-settings reader rejects symlinks and non-object JSON

`readRunSettingsResult` SHALL treat only `ENOENT`/`ENOTDIR` on `runs/_run-settings.json` as `absent: true`, SHALL reject symlinked or non-regular files with `{ ok: false, code: 'settings-unreadable' }`, and SHALL reject `null`, array, or scalar JSON with `{ ok: false, code: 'settings-unreadable' }`.

#### Scenario: Symlinked or non-object _run-settings.json returns settings-unreadable

- **WHEN** `runs/_run-settings.json` is a symlink or contains `null`, `[]`, or a scalar JSON value
- **THEN** `readRunSettingsResult(workspace)` returns `{ ok: false, absent: false, code: 'settings-unreadable' }`

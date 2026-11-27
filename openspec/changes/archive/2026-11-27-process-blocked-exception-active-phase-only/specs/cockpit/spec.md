## ADDED Requirements

### Requirement: Process blocked exception attaches only to the active blocked phase

When `state.status` is `'blocked'`, `buildProcessDetail` SHALL attach `{ key: 'blocked' }` only to phases whose derived `phase.state` is `'blocked'`, leaving completed (`done`), future (`pending`), skipped (`skipped`), and `n/a` phases without a `blocked` exception.

#### Scenario: Done and pending phases keep null exception when run is blocked

- **WHEN** `buildProcessDetail` reads a run at `phase: 'simulated'` with `status: 'blocked'`
- **THEN** only the `simulated` phase carries `exception: { key: 'blocked' }` while `done` (`intake`, `framed`, `basis`) and `pending` (`reviewed`, `candidates`, `validated`, `closed`) phases have `exception: null`

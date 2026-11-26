# Delta for cockpit

## ADDED Requirements

### Requirement: Session-scoped cockpit projection ignores unrelated single runs

A session-scoped `/bizsim/projection?session=<id>` lookup SHALL resolve a run only from an explicit binding, the session's effective working directory, or a run whose `state.session_id` equals that session id; it SHALL NOT fall back to an unrelated single run in the workspace.

#### Scenario: Fresh unbound session in a single-run workspace answers no-run

- **WHEN** a workspace contains one existing run owned by another session (or unowned) and an unbound session requests `/bizsim/projection?session=<id>`
- **THEN** the route answers `404` with `code: 'no-run'` instead of projecting that run
- **AND** once a run is bound via `/bizsim/session/enter` or records `state.session_id` equal to `<id>`, the route projects that run

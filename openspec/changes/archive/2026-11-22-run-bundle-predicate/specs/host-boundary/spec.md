# Spec Delta — host-boundary

## MODIFIED Requirements

### Requirement: The host half binds a session to its run bundle

The host half SHALL bind a session to a contained run through
`POST /bizsim/session/enter`, using the public Agent registry and
`workingDirectory.set`, and SHALL expose `GET /bizsim/workspace` (env → setup
record → null) read-only. A binding failure SHALL leave the session usable and
never fail agent creation. A cwd-is-run session SHALL be rejected as legacy. A
run bundle without its `RUN_RECORD.md` SHALL NOT be a binding target.

#### Scenario: A bound session

- **WHEN** a session created on `<ws>` is bound to `<ws>/runs/case-x`, and the
  client reads `GET /bizsim/workspace`
- **THEN** the effective working directory is that run, the session log records
  one `working-directory/change`, and the startup lookup returns the workspace
  (env → setup record) or null without writing

#### Scenario: A run outside the workspace

- **WHEN** the request names a run outside `<ws>/runs`, or the session's header
  cwd is a run directory
- **THEN** the route rejects, the session keeps its workspace directory, and a
  cwd-is-run session gets a migration message

#### Scenario: An unknown session

- **WHEN** the request names a session with no live Agent
- **THEN** the route answers with a diagnostic error and creates nothing

#### Scenario: A state-only directory

- **WHEN** the request names a directory carrying `state.json` but no
  `RUN_RECORD.md`
- **THEN** the host reports it as not a run bundle and leaves the session
  unbound, and the cockpit agrees it is not a renderable run

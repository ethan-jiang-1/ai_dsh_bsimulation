# Spec Delta — host-boundary

## MODIFIED Requirements

### Requirement: The host half binds a session to its run bundle

The host half SHALL accept a session-to-run binding through `POST /bizsim/session/enter` with `{ sessionId, run }`, resolve the live Agent with the public registry, validate that the run lives under that session workspace's `runs/`, and move the agent's effective working directory with `workingDirectory.set`. It SHALL expose `GET /bizsim/workspace` (env → setup record → null) read-only. A binding failure SHALL leave the session usable at its workspace root and SHALL never fail agent creation. A session whose header cwd is a run SHALL be rejected with a migration message.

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

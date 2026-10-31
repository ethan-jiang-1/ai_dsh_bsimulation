# Spec Delta — host-boundary

## ADDED Requirements

### Requirement: The host half binds a session to its run bundle

The host half SHALL accept a session-to-run binding through
`POST /bizsim/session/enter` with `{ sessionId, run }`, resolve the live Agent with the public
registry, validate that the run lives under that session workspace's `runs/`,
and move the agent's effective working directory with `workingDirectory.set`. A
binding failure SHALL leave the session usable at its workspace root and SHALL
never fail agent creation.

#### Scenario: A bound session

- **WHEN** a session created on `<ws>` is bound to `<ws>/runs/case-x`
- **THEN** the effective working directory is that run and the session log
  records one `working-directory/change`

#### Scenario: A run outside the workspace

- **WHEN** the request names a run outside `<ws>/runs`
- **THEN** the route rejects and the session keeps its workspace directory

#### Scenario: An unknown session

- **WHEN** the request names a session with no live Agent
- **THEN** the route answers with a diagnostic error and creates nothing

## MODIFIED Requirements

### Requirement: The host half reads the effective session directory from the public service

The host half SHALL resolve a session's run from its binding first, then from
`ctx.workingDirectory.get(session)` when that directory is itself a run
(legacy), and SHALL fall back to `session.header.cwd` only when the service is
absent. It SHALL NOT use `process.cwd()` for this lookup.

#### Scenario: The service is available

- **WHEN** the working-directory service returns a directory different from the
  session header
- **THEN** the HITL answerer and web-egress guard use the service directory

#### Scenario: The service is absent

- **WHEN** the working-directory service is not mounted
- **THEN** both listeners fall back to the session header without throwing

#### Scenario: The service throws

- **WHEN** the service lookup throws
- **THEN** the listeners fall back to the session header and do not fail the
  request

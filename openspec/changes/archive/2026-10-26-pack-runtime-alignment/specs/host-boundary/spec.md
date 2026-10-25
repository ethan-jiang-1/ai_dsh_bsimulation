# Spec Delta

## ADDED Requirements

### Requirement: The host half reads the effective session directory from the public service

The host half SHALL resolve the run directory from
`ctx.workingDirectory.get(session)` when the working-directory service is
available, and SHALL fall back to `session.header.cwd` only when it is not. It
SHALL NOT use `process.cwd()` for this lookup.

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

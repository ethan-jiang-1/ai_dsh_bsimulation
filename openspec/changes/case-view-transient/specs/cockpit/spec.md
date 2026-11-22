# Spec Delta — cockpit

## ADDED Requirements

### Requirement: The Cases page opens a transient viewer session

The client SHALL open a case from the Cases page in a session created on the project cwd, not attached to the workspace session list, and SHALL bind it with `mode: view`. The viewer's header cwd SHALL remain the project; its effective working directory SHALL be the case; the case owner SHALL NOT change. A subsequent new session in the same workspace SHALL NOT reuse the viewer, and an unbound new session SHALL read as no-case.

#### Scenario: A case is opened

- **WHEN** a user opens a case from the Cases page
- **THEN** the client creates a session on the project cwd and binds the case with `mode: view`

#### Scenario: The viewer is not a workspace member

- **WHEN** the viewer is created
- **THEN** it is not added to the workspace session list, so the blank-session reuse cannot select it

#### Scenario: A new session follows

- **WHEN** a new session is created in the same workspace after the viewer
- **THEN** its projection is 404 `no-run` and the cockpit shows the no-case state

#### Scenario: Explicit bind is unchanged

- **WHEN** a session is explicitly bound to its own run
- **THEN** its projection still returns that run

#### Scenario: Legacy cwd-is-run is still refused

- **WHEN** a session whose header cwd is a run has no view binding
- **THEN** the resolver still rejects it as legacy

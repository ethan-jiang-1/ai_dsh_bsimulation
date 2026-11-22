# Spec Delta — cockpit

## ADDED Requirements

### Requirement: The cases home marks the run its session is bound to

The cases home SHALL mark as current the run a session is effectively bound to,
including the working directory a viewer session sets. When the answering host
resolves no run for the session, no run SHALL be marked. The project workspace path
alone SHALL NOT mark one of its runs current, and a run owned by another session
SHALL NOT be marked unless the session is bound to it.

#### Scenario: A viewer-opened run

- **WHEN** a viewer session's effective working directory is one of the listed runs
- **THEN** that run's card carries the current marker and sorts into the current group

#### Scenario: An owner-bound session

- **WHEN** the session that created a run opens the cases home
- **THEN** its run is still marked current

#### Scenario: A project-only session

- **WHEN** the session's working directory is the project and it is bound to no run
- **THEN** no run is marked current

#### Scenario: A session with no resolvable run

- **WHEN** the host cannot resolve a live run for the session
- **THEN** the cases home renders every row unmarked, as before

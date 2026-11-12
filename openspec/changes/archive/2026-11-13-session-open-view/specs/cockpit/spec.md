# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The client binds the run created by its session

The client SHALL bind an unbound run whose `state.session_id` equals the current session via `/bizsim/session/enter`; it SHALL NOT parse option labels, create the case from H0, or scan a runs root. A run owned by another session SHALL NOT be bound, and the route, session link, and `bsim session` SHALL refuse that rebind without changing the working directory; a repeated id SHALL be idempotent. A `mode: view` request MAY point the working directory at that run without changing its owner.

#### Scenario: A created run binds

- **WHEN** a run in the workspace carries the current session id and is unbound
- **THEN** the client calls `session/enter` and the run's working directory
  becomes the run

#### Scenario: Another session's run is not bound

- **WHEN** a run carries a different session id
- **THEN** the client leaves it alone, and the host auto-link / route / CLI
  returns a readable refusal without changing `state.session_id`

#### Scenario: The same session repeats

- **WHEN** the recorded session calls the bind again
- **THEN** the operation is idempotent and the working directory / trace
  provenance does not change

#### Scenario: An unbound run still binds

- **WHEN** a run has no `session_id`
- **THEN** the first live session can bind it as before

#### Scenario: A linked case opens read-only

- **WHEN** the manager opens a run owned by another session
- **THEN** the client asks `/bizsim/session/enter` for `mode: view`, the
  working directory becomes the run, and `state.session_id` stays unchanged

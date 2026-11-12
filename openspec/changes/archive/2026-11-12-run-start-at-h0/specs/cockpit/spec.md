# Spec Delta

## ADDED Requirements

### Requirement: The client binds the run created by its session

The client SHALL bind a run in its workspace whose `state.session_id` equals the
current session and which is not yet bound, by calling
`/bizsim/session/enter`. It SHALL NOT parse option labels to derive
`run_type`, SHALL NOT create the case from the H0 answer, and SHALL NOT scan a
runs root. A run created by another session SHALL NOT be bound.

#### Scenario: A created run binds

- **WHEN** a run in the workspace carries the current session id and is unbound
- **THEN** the client calls `session/enter` and the run's working directory
  becomes the run

#### Scenario: Another session's run is not bound

- **WHEN** a run carries a different session id
- **THEN** the client leaves it alone

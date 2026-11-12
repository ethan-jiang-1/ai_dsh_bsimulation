# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The client binds the run created by its session

The client SHALL bind a run in its workspace whose `state.session_id` equals the
current session and which is not yet bound, by calling
`/bizsim/session/enter`. It SHALL NOT parse option labels to derive
`run_type`, SHALL NOT create the case from the H0 answer, and SHALL NOT scan a
runs root. A run created by another session SHALL NOT be bound.

The host bind route (`/bizsim/session/enter`), the host session link, and
`bsim session` SHALL refuse to change an existing `state.session_id` to a
different session. Repeating the same session id SHALL stay idempotent. A
refused bind SHALL NOT change the live session's working directory.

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

# Spec Delta — cockpit

## ADDED Requirements

### Requirement: Run settings writes serialize and recover

The client SHALL serialize run-settings writes per workspace in call order; a
delayed locale handoff SHALL NOT overwrite a later save, and an older response
SHALL NOT replace a newer value. A failed settings read or locale write SHALL be
retried a bounded number of times. An empty session cwd SHALL clear the settings
workspace.

#### Scenario: A delayed locale write loses to a later save

- **WHEN** a locale POST is in flight and the human saves a pace
- **THEN** the save is sent after the locale POST, the final file carries the
  human pace, and the entry shows that pace

#### Scenario: An older response is stale

- **WHEN** a newer save has already been issued and an older response arrives
- **THEN** the cache and the visible settings keep the newer value

#### Scenario: A failed read recovers

- **WHEN** the first settings GET fails and a bounded retry (or a second
  subscriber) succeeds
- **THEN** the entry leaves its fallback and shows the loaded pace

#### Scenario: A failed locale write retries

- **WHEN** the locale POST fails and a bounded retry succeeds
- **THEN** `locale` is recorded and H0 can follow the interface language

#### Scenario: The session cwd clears

- **WHEN** the active session's cwd becomes empty
- **THEN** the settings page stops using the previous workspace and shows the
  startup workspace or the no-workspace state

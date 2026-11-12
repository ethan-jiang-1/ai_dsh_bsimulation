# Spec Delta — host-boundary

## ADDED Requirements

### Requirement: The host session link retries a case created later

The host session link SHALL NOT mark a session settled merely because its
workspace has no run. A later session event SHALL re-resolve the workspace and
link a case created in that session; successful links stay idempotent and an
owner refusal stays a warning with no state change.

#### Scenario: No case at the first event

- **WHEN** a session event arrives before any case exists in its workspace
- **THEN** the session stays retryable and no file is written

#### Scenario: A case appears later

- **WHEN** the same session creates a case and its log records that run as the
  working directory
- **THEN** the next session event links `state.session_id` through the normal
  owner/workspace checks

#### Scenario: The case is owned by another session

- **WHEN** the later case carries a different `session_id`
- **THEN** the link warns and leaves the owner unchanged

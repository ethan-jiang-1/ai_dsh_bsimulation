# Spec Delta

## ADDED Requirements

### Requirement: The trace gate requires the run goal at close

`bsim check --gate trace` SHALL read the linked Lead's `goal/change` events. For
a run at `closed`, `closed_unpublished`, or `accepted_working_view`, it SHALL
require one goal with a non-empty objective and phase `complete`; for `blocked`
or `superseded`, it SHALL require `complete` or `blocked`. A missing goal or a
missing terminal phase SHALL fail.

#### Scenario: A closed run without a goal fails

- **WHEN** a closed run's Lead log has no `goal/change` create
- **THEN** the trace gate fails naming the missing goal

#### Scenario: A closed run with an active goal fails

- **WHEN** a closed run's goal is still active
- **THEN** the trace gate fails naming the non-terminal goal

#### Scenario: A complete goal passes

- **WHEN** a closed run's goal has a non-empty objective and phase complete
- **THEN** the trace gate passes the goal check

#### Scenario: A blocked run may carry a blocked goal

- **WHEN** a run is blocked or superseded and its goal is complete or blocked
- **THEN** the trace gate passes the goal check

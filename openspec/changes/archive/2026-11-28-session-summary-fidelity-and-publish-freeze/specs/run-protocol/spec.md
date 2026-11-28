## MODIFIED Requirements

### Requirement: A closed run keeps a frozen trace summary

A run bundle SHALL freeze `logs/session-summary.json` at close and refresh it on publish while the DSH session log is reachable, and `bsim trace` SHALL fall back to that frozen record when the log is gone without presenting it as a live re-read.

#### Scenario: Closing a run with a reachable log

- **WHEN** a run advances to `closed` and its session log can be read
- **THEN** `logs/session-summary.json` holds the projection, its `frozen_at` time,
  and the source log identity
- **AND** the raw log is not copied into the run bundle

#### Scenario: Publishing a closed run refreshes the frozen trace summary

- **WHEN** a closed run executes `publish` (`accepted_working_view`) while its session log is reachable
- **THEN** `logs/session-summary.json` is refreshed with the updated `frozen_at` time, turn outcome, counts, and goal state

#### Scenario: A closed run whose home is gone

- **WHEN** the session log is no longer reachable and a frozen summary exists
- **THEN** `bsim trace` prints the frozen facts, the time they were frozen, and the
  log they came from
- **AND** it does not print `no session log linked; symptoms unavailable`

#### Scenario: A readable log wins

- **WHEN** the session log is readable
- **THEN** `bsim trace` reports the live log and does not consult the frozen record

#### Scenario: Nothing to freeze

- **WHEN** a run closes or publishes with no linked session, or with a log that cannot be read
- **THEN** advancing and publishing still succeed and leave no stale live assumption

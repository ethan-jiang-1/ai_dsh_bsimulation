# Spec Delta

## ADDED Requirements

### Requirement: Publish accepts a portable present receipt

`bsim publish` SHALL accept a matching `logs/present.jsonl` receipt as evidence
that FINAL was presented when the DSH session log is absent, unreadable, or
records a stale absolute path. The receipt SHALL match the case's
`state.session_id` and a case-relative FINAL path. The session log SHALL remain
the primary evidence; when a readable log contains the present record, publish
SHALL use it. If neither a matching receipt nor a matching log exists, publish
SHALL fail with both locations named.

#### Scenario: A moved case with a receipt

- **WHEN** a closed-unpublished case is copied to another directory and its
  `logs/present.jsonl` names the linked session and `deliverables/FINAL.md`
- **THEN** `bsim publish` sets `accepted_working_view` without the original
  session log

#### Scenario: A receipt for another session

- **WHEN** the receipt names a different session id
- **THEN** publish ignores it and falls back to the log; with no matching log
  it fails and names the receipt path

#### Scenario: A receipt for another file

- **WHEN** the receipt names `deliverables/OTHER.md`
- **THEN** publish does not accept it as FINAL evidence

#### Scenario: Log only

- **WHEN** no receipt exists and the original log contains a matching
  `deliverables/presented` event
- **THEN** publish succeeds exactly as before

#### Scenario: Neither source

- **WHEN** no matching receipt exists and no readable log is available
- **THEN** publish fails and names the receipt path and the session log path

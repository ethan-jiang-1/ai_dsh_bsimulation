## ADDED Requirements

### Requirement: Publishing requires a present record

`bsim publish` SHALL set `accepted_working_view` only when
`deliverables/FINAL.md` exists and the linked DSH session log contains a
`deliverables/presented` event whose `files[].path` resolves to that file. A
missing session link, unset `DSH_HOME`, missing log, or absent present record
SHALL fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run’s log has no present event for FINAL
- **THEN** publish fails naming the missing record, status is unchanged, and a
  FAIL row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset at publish time
- **THEN** publish fails with an actionable message and status is unchanged

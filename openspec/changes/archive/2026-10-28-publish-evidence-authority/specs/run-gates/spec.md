# Spec Delta

## MODIFIED Requirements

### Requirement: Publishing requires a present record

`bsim publish` SHALL set `accepted_working_view` only when FINAL exists and
present evidence resolves to it. Evidence SHALL be a `deliverables/presented`
record in a readable session log, or a matching `logs/present.jsonl` receipt
when the log is absent, unreadable, or of an unsupported generation. A readable
log SHALL be the evidence. Missing evidence or a failing reconciliation SHALL
fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run has neither a matching receipt nor a log record
- **THEN** publish fails naming both locations, status is unchanged, and a FAIL
  row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset and a matching receipt exists
- **THEN** publish accepts the receipt instead of failing on the missing home

#### Scenario: Receipt without a readable log

- **WHEN** no session log is readable and `logs/present.jsonl` has a receipt for
  the linked session and FINAL
- **THEN** `bsim publish` sets `accepted_working_view`

#### Scenario: Receipt disagrees with the log

- **WHEN** a readable log exists and the receipt's `seq` does not match a
  `deliverables/presented` event for the linked session
- **THEN** publish fails closed and names the receipt path and the log path

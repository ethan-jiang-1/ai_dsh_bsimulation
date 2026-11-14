# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: Publish accepts a portable present receipt

`bsim publish` SHALL accept a matching `logs/present.jsonl` receipt only when
the session log is absent, unreadable, or an unsupported generation. A readable
log SHALL be the evidence, and a receipt SHALL reconcile to it by `seq`, plus
`call_id` when both carry one, and the presented FINAL SHALL be this case's
current FINAL or a case root recorded in this case's `logs/migration.json` as
its migration source; a same-named case elsewhere SHALL NOT reconcile. A
failing reconciliation SHALL fail closed and name both locations. A receipt-only
acceptance SHALL be recorded in the check log as `receipt-only`. With neither
source, publish SHALL fail and name both.

#### Scenario: A moved case with a receipt

- **WHEN** a closed-unpublished case is moved with a recorded `migrated_from`
  and its receipt matches the log event at the old path, with no log readable
- **THEN** `bsim publish` sets `accepted_working_view` and the row names
  `receipt-only`

#### Scenario: A different case with the same basename

- **WHEN** the log's presented FINAL belongs to another case with the same
  basename and no migration record names it
- **THEN** publish fails closed and leaves the status unchanged

#### Scenario: A receipt for another session

- **WHEN** the receipt names a different session id
- **THEN** publish ignores it and falls back to the log; with no matching log it
  fails and names the receipt path

#### Scenario: A receipt for another file

- **WHEN** the receipt names `deliverables/OTHER.md`
- **THEN** publish does not accept it as FINAL evidence

#### Scenario: Log only

- **WHEN** no receipt exists and the original log contains a matching
  `deliverables/presented` event for this case
- **THEN** publish succeeds exactly as before

#### Scenario: Neither source

- **WHEN** no matching receipt exists and no readable log is available
- **THEN** publish fails and names the receipt path and the session log path

#### Scenario: A moved case whose log still exists

- **WHEN** the copied case's receipt matches an event `seq` in the readable log,
  whose recorded path is the pre-move absolute path, and the case records that
  path as its migration source
- **THEN** publish succeeds on the log and the check-log row names `session log`

#### Scenario: A receipt that does not reconcile

- **WHEN** a readable log has no `deliverables/presented` event at the receipt's
  `seq`, or the `call_id` differs where both carry one
- **THEN** publish fails closed, names the receipt path and the log path, and
  status is unchanged

#### Scenario: An unsupported generation

- **WHEN** the linked session directory holds only a `session.vN` generation this
  pack does not read, and a matching receipt exists
- **THEN** publish accepts the receipt and the row names `receipt-only` plus the
  generation

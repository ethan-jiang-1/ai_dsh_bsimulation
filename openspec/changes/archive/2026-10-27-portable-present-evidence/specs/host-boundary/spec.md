# Spec Delta

## ADDED Requirements

### Requirement: The host half records a portable present receipt

When the host half is mounted, it SHALL observe `session/event` and, for a
`deliverables/presented` event whose file belongs to a BizSim case, append one
schema-1 row to that case's `logs/present.jsonl`. The row SHALL carry the
session id, event seq, call id, turn, a case-relative slash-separated path, a
timestamp, and the pack identity. The host half SHALL NOT write `state.json`,
add a session event type, or throw into the session when the case is read-only
or the event is malformed.

#### Scenario: A present event in a case

- **WHEN** the host half observes `deliverables/presented` for
  `<case>/deliverables/FINAL.md`
- **THEN** `logs/present.jsonl` gains one row with `path: "deliverables/FINAL.md"`

#### Scenario: A file outside a case

- **WHEN** the presented file is under a directory without `state.json` and
  `RUN_RECORD.md`
- **THEN** no receipt is written and the event continues

#### Scenario: A read-only case

- **WHEN** the case directory refuses the append
- **THEN** the host half reports the failure without throwing and the session
  event continues

#### Scenario: Another pack's state

- **WHEN** the ancestor `state.json` names `agent_pack.name` other than
  `dsh-bizsim-pack`
- **THEN** the host half does not write a receipt

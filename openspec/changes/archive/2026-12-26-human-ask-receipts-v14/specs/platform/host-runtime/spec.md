## ADDED Requirements

### Requirement: The host half records portable human ask receipts

When mounted, `bizsim-host` SHALL observe `tools/result` for `ask_user_question` and `session/event` for `user/message` (`source.kind === 'user-question-reply'`, `outcome === 'answered'`), ignoring subagent/view sessions, `pending: true`, and all-empty skips. Valid answers SHALL append `0600` schema-1 rows to `logs/asks.jsonl` (or buffer in memory pre-case and flush on bind). Host egress SHALL deny agent mutations to `logs/asks.jsonl` and `logs/asks.invalidated.json`.

#### Scenario: Valid sync and deferred answers record receipts while pending, skipped, and agent writes are blocked

- **WHEN** a Lead session completes a non-pending non-empty `ask_user_question`, receives a deferred `user-question-reply`, answers pre-case before binding, or attempts to write `logs/asks.jsonl`
- **THEN** valid answers land as `0600` rows in `logs/asks.jsonl` (flushing buffered H0 answers on bind), `pending`/empty skips and subagent/view sessions produce no rows, and agent writes fail with `BIZSIM_ASK_RECEIPT_WRITE_DENIED`

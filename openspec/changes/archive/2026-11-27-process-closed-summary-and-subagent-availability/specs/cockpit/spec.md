## ADDED Requirements

### Requirement: Unclosed phases stay pending summary and unavailable subagents surface a disabled state

When `closed` phase has `phase.state === 'pending'`, `buildProcessDetail` SHALL emit `closedPending` even if `deliverables/FINAL.md` exists; each `d.subagents` entry SHALL include `available: boolean` from session-log lookup, and `ProcessTab` SHALL render entries with `available === false` as disabled with localized `process.subagentUnavailable` text without invoking `openResource`.

#### Scenario: Pending closed phase keeps closedPending and missing subagent stays disabled

- **WHEN** `buildProcessDetail` reads an unclosed run containing `deliverables/FINAL.md` and a `state.subagents` id with no readable session log on disk
- **THEN** the `closed` phase summary key is `closedPending`, that subagent row carries `available: false`, and `ProcessTab` renders it disabled with `process.subagentUnavailable` and makes zero `openResource` calls

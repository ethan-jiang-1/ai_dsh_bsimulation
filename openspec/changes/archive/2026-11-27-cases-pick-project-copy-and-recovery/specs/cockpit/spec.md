## ADDED Requirements

### Requirement: Cases empty-state project picker shows selection copy and recovers from stalled pickers

When the empty-workspace `Cases` surface starts `pickProject()`, it SHALL show `cases.picking` while pending instead of `new.submitting`, track mount and request sequence, and recover to an enabled button showing `cases.pickUnavailable` or the rejection message if `pickProject()` stalls past `pickTimeoutMs` (default 10000ms) or fails, while `null` cancellation still shows `cases.pickCanceled` with zero writes.

#### Scenario: Clicking project picker shows selection copy and recovers after timeout

- **WHEN** `Cases` has zero workspaces and the user activates `cases.pickProject` while `pickProject()` stalls unresolved
- **THEN** the button initially shows `cases.picking` (never `new.submitting`) while disabled
- **AND** once `pickTimeoutMs` elapses, the button recovers to enabled `cases.pickProject` and displays `cases.pickUnavailable`

#### Scenario: Canceled or rejected picker restores button cleanly

- **WHEN** `pickProject()` resolves to `null` or rejects with an error
- **THEN** the button returns to enabled state and displays `cases.pickCanceled` for `null` or `cases.pickFailed` with the error message on rejection

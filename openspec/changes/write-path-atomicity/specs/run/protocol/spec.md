## ADDED Requirements

### Requirement: Receipt appends serialize under the case lock against rerun invalidation

`appendPresentReceipt`, `appendAskReceipt` (via `appendPrivateReceipt`), and host `recordPresentEvent` SHALL hold the canonical case lock (`withLock(runDir)`, re-entrant in-process) so receipt appends serialize with `bsim rerun`'s invalidation, truncation, and marker commit without deadlock. Contention exceeding `BSIM_LOCK_WAIT_MS` SHALL fail closed.

#### Scenario: Concurrent receipt appends wait for or fail closed against rerun invalidation

- **WHEN** another process holds `<runDir>/.bsim.lock` across a rerun invalidation window, or the same process invokes receipt appends and `bsim rerun` inside `withLock(runDir)`
- **THEN** cross-process appends fail closed when the wait budget expires or serialize cleanly behind the rerun commit (never lost or silently orphaned before invalidation), and same-process nested calls complete with zero deadlock

### Requirement: Retry circuit breaker fingerprints case state by content rather than mtime

The retry circuit breaker's `state.json` change fingerprint SHALL hash file bytes (alongside size and parsed lifecycle fields) and SHALL NOT depend on filesystem `mtimeMs`. Identical content with a bumped `mtimeMs` SHALL NOT falsely reset a tripped breaker, while changed content with identical `mtimeMs` and byte length SHALL reset the breaker.

#### Scenario: Breaker ignores mtime-only touches and resets on same-mtime content changes

- **WHEN** a tripped breaker's bound `state.json` is touched with a newer `mtimeMs` without byte changes, versus rewritten with different content of identical byte length and identical `mtimeMs`
- **THEN** the `mtimeMs`-only touch keeps the breaker tripped, and the same-`mtimeMs` content change resets the breaker

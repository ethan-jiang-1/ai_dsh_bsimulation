# Design: cli-writer-lock-and-toctou

## Context

`withLock(runDir, fn)` in `packages/bizsim-pack/src/lib/state.mjs` is re-entrant per process (`heldLocks.has(dir)`). Four CLI commands (`research`, `advance`, `accept-pack`, `block`) perform read-check-write sequences across case files without holding `withLock(runDir)` for the full critical section, violating the single atomic writer contract (`run/protocol::state.json has one atomic writer with bounded lock wait`).

## Goals / Non-Goals

- **Goals:**
  - Close read-check-write TOCTOU windows in `research` (`plan`/`approve`/`record`/`accept`), `advance` (pre-gate `writeCurrent`), `accept-pack`, and `block`.
  - Preserve existing sequential behavior and parked-advance stale-state refusal (`tests/lib/run/state.e2e.mjs`).
  - Cover all 4 commands with deterministic concurrency regressions in `tests/cli/concurrency.e2e.mjs`.
- **Non-Goals:**
  - Changing the `withLock` primitive (addressed in `lock-primitive-atomic-claim`).
  - Locking `bsim check`'s check-log append (`2026-12-02-check-command-writes-check-log-without-lock`).
  - Changing `adopt`/`export` copy or target exclusivity (addressed separately).

## Decisions

1. **`research.mjs` (`BUG-384`)**: Keep pure flag validation and external `--file` read outside the lock; wrap all case read-check-write sections of `plan`, `approve`, `record`, and `accept` inside `withLock(runDir, ...)`.
2. **`lifecycle.mjs::advance` (`BUG-386`)**: Wrap the pre-gate `writeCurrent` inside `withLock(runDir, ...)` and re-check `fresh.phase === state.phase && fresh.revision === state.revision` before writing, so `CURRENT.md` is never overwritten from a stale snapshot. Remove the unlocked `catch`-block `writeCurrent`.
3. **`compat.mjs::acceptPack` (`BUG-388`)**: Wrap `readState`, schema check, `compareAgentPack`, `mutateState`, and `appendCheckLog` inside one `withLock(runDir, ...)`.
4. **`ledger.mjs::block` (`BUG-389`)**: Wrap `readState`, terminal checks (`closed`/`blocked`/`superseded`), `appendFeedback`, and `appendJournal` inside one `withLock(runDir, ...)`.

## Alternatives

- **Holding `withLock` across the entire `advance` gate run:** Rejected because `tests/lib/run/state.e2e.mjs` specifically requires a parked `advance` to detect that the run moved while it waited and fail with `run moved while the advance was parked`, and keeping gate evaluation outside the lock avoids holding `.bsim.lock` across potentially slower session-log scans.
- **Per-file lock files (`research.lock`, `feedback.lock`):** Rejected because `research approve` and `block` span `state.json`, `DECISIONS.md`, `FEEDBACK.md`, and `CURRENT.md`; splitting locks reintroduces cross-file races and deadlock hazards.

## Risks / Trade-offs

- Re-entrant `withLock` calls (`appendDecision`, `mutateState`, `appendFeedback` inside an outer `withLock`) rely on `heldLocks.has(dir)` in `state.mjs`; this is already an established single-process re-entrancy invariant tested across `state.e2e.mjs` and `concurrency.e2e.mjs`.
- Slightly longer lock hold during `research record`/`accept` (milliseconds for local JSON/Markdown writes), well within the 2000ms default `BSIM_LOCK_WAIT_MS`.

# Design: case-lock-authority

## Context

`state.mjs::withLock` is the cross-process writer lock: an `O_EXCL` create at `<case>/.bsim.lock`
carrying `pid:token`, a bounded wait (`BSIM_LOCK_WAIT_MS`, default 2000ms), and stale-token reclaim.
`appendDecision` holds it across the `DECISIONS.md` append and the `state.json` mutation.

`case-archive.mjs::archiveCase` runs inside `withCaseMove`, which validates the source realpath, the
target domain and target emptiness — but no lock. It *samples* `.bsim.lock` and renames.
`withLock` is exported and was not imported.

Touched plane: deterministic software plane. No vendor edit.

## Goals / Non-Goals

Goals: the archive joins the writer lock; a moved bundle never carries the lock; stale locks still
reclaim so a crashed writer does not block an archive forever.

Non-goals: `restore`/`purge` locking (BUG-358), the failure text a writer sees when its bundle moved
(separate readability defect), any schema or path change.

## Decisions

1. **Join the lock, do not sample it.** `archiveCase` wraps read → sidecar → rename in
   `withLock(source, …)`. The wait budget is the existing one, so an archive that cannot get the lock
   fails closed with `run is locked by another bsim process`, not with a bespoke refusal.
2. **Remove the carried lock at the target.** The lock file is inside the bundle, so `rename` moves it.
   `withLock`'s cleanup resolves `<source>/.bsim.lock`, which no longer exists after the move; the
   mover deletes `<target>/.bsim.lock` explicitly, inside the same hold.
3. **Stale locks stay reclaimable.** `withLock` already reclaims a token whose pid is gone; the archive
   therefore proceeds on a dead lock instead of refusing. Only a live holder makes it wait.

## Alternatives

- Keep the sampling and add a rename retry: retries a race instead of removing it, and a writer that
  commits between the sample and the rename still loses.
- Hold the lock and skip the carried-lock cleanup: the archived bundle keeps a lock whose owner is
  gone, so `restore`/`purge` see a "locked" archive forever.
- Put the lock outside the bundle (`<runs>/.case-locks/`): the right long-term shape, but it changes
  the lock's identity for every writer; that is a separate change with its own migration.

## Risks / Trade-offs

- An archive now waits up to the lock budget instead of failing fast. That is the contract: a move must
  not interleave with a commit. Operators can widen `BSIM_LOCK_WAIT_MS`.
- `restore`/`purge` still do not take the lock, so the family is only partly closed; BUG-358 carries it
  and the card's boundary names it.
- Removing `<target>/.bsim.lock` assumes no writer legitimately holds a lock at the destination; the
  destination is a fresh `__stamp` name under `.archive`, so no live writer can.

## Migration Plan

none: no schema, path, or lock-file name change.

## Open Questions

none

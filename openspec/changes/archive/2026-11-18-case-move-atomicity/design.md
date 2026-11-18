# Design

## Context

Both commands move first so the audit row is written into the *new* location:
`appendCheckLog(target, 'archive', …)` after `renameSync(source, target)`. A failed append
throws out of the function with the move already done (and archive's sidecar written). The
grammar's `G19` names the append; nothing names the move.

## Goals / Non-Goals

- Goal: a failed command leaves the tree where the error says it is: source in place.
- Goal: the success path is unchanged (target naming, sidecar, audit row).
- Non-goal: redesign the lifecycle (journal, two-phase marker). The move is a same-run-set
  rename; rolling it back is enough.
- Non-goal: change the lock, the sidecar schema, or the purge audit.

## Decisions

1. **Rollback on append failure.** Wrap the append; on error, `renameSync(target, source)`
   restores the case, remove the archive sidecar (it was written before the move), and
   rethrow with a message that names the rollback. Restore keeps its sidecar (it is deleted
   only after a successful append).
2. **A failed rollback is reported, not hidden.** If restoring the move also fails, the
   error names the destination and both messages: "moved the case to X … rollback failed".
   That is the other legal outcome the cards allow ("or report moved").
3. **Append after the move, not before.** Writing the row into the source and then moving
   would also work, but it records a success row before the move can fail; rollback keeps
   the row and the move in the same direction.

## Alternatives

- **Append before the move.** Rejected: a failed rename would leave a success row on the
  source, which is the same lie in the other direction.
- **A marker file ("moved, audit pending").** Rejected: a third state to recover from, for
  a same-filesystem rename that can simply be undone.
- **Do not fail the command when the append fails.** Rejected: silent audit loss.

## Risks / Trade-offs

- The rollback assumes the destination can be renamed back (same filesystem, permissions
  unchanged); a failure there is reported with the destination.
- A partially written audit row is possible if the append fails mid-write; the row is
  appended atomically enough for a same-file append, and the rollback keeps the case's own
  log with it.
- The error is a plain `Error` (with the append's message) rather than a `GrammarError`;
  the CLI's message path is unchanged for the success case.

## Migration Plan

No migration. Land the two regressions red, add the rollback, re-cut the artifact (the
module ships), run the spec lane, and archive with the cards.

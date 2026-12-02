# Design: case-move-lock-and-archive-refusal

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-358 | `bsim restore` or `bsim purge` while another process holds `.bsim.lock` | Move/delete executes immediately without waiting for the writer lock | `tests/cli/concurrency.e2e.mjs :: restore and purge wait for a live writer lock` |
| BUG-359 | Writer (`decide`/`withLock`) or second `archive` targets a bundle moved to `.archive` | Raw `ENOENT` or `state.json missing` without naming `.archive` | `tests/cli/concurrency.e2e.mjs :: a writer whose bundle was archived gets a readable refusal, not ENOENT` |
| BUG-360 | Throw between archive rename and carried-lock removal (e.g., rollback failed) | `target/.bsim.lock` remains inside the archived bundle | `tests/lib/case/case-archive.spec.mjs :: a throwing carried-lock removal still leaves no lock in the archive` |
| BUG-387 | Late unlocked/post-lock write (`appendCheckLog`, `writeAtomic`, `appendContained`, `trace --write`) after archive | `mkdirSync({ recursive: true })` recreates ghost case dir blocking `bsim restore` | `tests/cli/concurrency.e2e.mjs :: unlocked and post-lock writers never recreate a ghost directory after archive` |

## Context

`case-ops.mjs::withCaseMove` is the shared boundary guard for `archiveCase`, `restoreCase`, and `purgeCase`, but `BUG-344` only wrapped `archiveCase`'s callback in `withLock`. Moving lock acquisition into `withCaseMove({ lockSource: true })` deletes the per-caller obligation. Similarly, `write.mjs` (`writeAtomic`, `writeTransaction`, `appendContained`) is the sole case-document write channel; refusing missing root dirs there stops every unlocked or post-lock writer from recreating a ghost directory after archive.

Touched plane: deterministic software plane (case move skeleton, writer lock, write channel). No vendor edit.

## Goals / Non-Goals

- **Goals**:
  - `archiveCase`, `restoreCase`, and `purgeCase` all acquire `withLock(source)` via `withCaseMove({ lockSource: true })`.
  - Both `archiveCase` and `restoreCase` remove any carried `.bsim.lock` at `target` in `finally`.
  - Missing-path failures (`withLock`, `readState`, `withCaseMove`, `write.mjs`) check `paths.mjs::archivedReplacementHint` once and emit a readable `.archive` pointer when the bundle was archived, while leaving never-existed paths unchanged.
  - `write.mjs` never recreates a missing `rootDir`, and `trace.mjs::writeTrace` holds `withLock`.
- **Non-Goals**:
  - Fixing CLI command-internal TOCTOU races (`research`, `advance`, `accept-pack`, `block` — next change C1c).
  - Changing `state.mjs` exported API surface (`archivedReplacementHint` lives in `paths.mjs`, keeping `module-surface.spec.mjs` intact).

## Decisions

1. **Move lock acquisition into `withCaseMove({ lockSource: true })`.** Ensures `archive`, `restore`, and `purge` share one locking choke point rather than per-handler wrappers.
2. **Place `removeCarriedLock(target)` in `finally` with a `deps` injection seam on `archiveCase`.** Guarantees zero lock residue in moved bundles across normal and rollback-failed exception exits, while allowing deterministic fault-injection tests.
3. **Single-owner `archivedReplacementHint(caseDir)` in `paths.mjs`.** Avoids circular imports and gives `state.mjs`, `case-ops.mjs`, and `write.mjs` one `.archive` detector without changing errors for runs that never existed.
4. **Root-existence guard (`assertExistingRootDir`) in `write.mjs`.** Every caller of `writeAtomic`/`writeTransaction`/`appendContained` writes inside an already-initialized case; refusing a missing `rootDir` before `mkdirSync` eliminates ghost directories across all CLI commands at once.

## Alternatives

- **Patch each CLI command (`advance`, `trace`, `publish`, `accept-pack`, `block`, `session`) individually to skip writes if archived**: misses future writers and leaves a TOCTOU gap between check and `mkdirSync`; guarding `write.mjs` closes the entire class at the shared channel.

## Risks / Trade-offs

- None; verified zero callers of `writeAtomic`/`writeTransaction`/`appendContained` expect `rootDir` itself to be created (all case creation uses `initRun` / `withStagedCaseDir`).

## Migration Plan

none: runtime lock/error/write guard with no on-disk schema change.

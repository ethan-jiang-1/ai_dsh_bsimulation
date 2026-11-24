# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-249` | `frame/GOAL.md` is a `G18` symlink so `deriveCompass` throws after the rotation | working dirs are gone, `state.json` unchanged, `history/iter-<old>` left behind so every retry fails `G20` | `tests/lib/run/failure-rerun.e2e.mjs :: rerun leaves iteration directories untouched and retryable when state/compass commit fails` |

## Context

`rerun` runs under `withLock`: rotate → `mutateState`. `rotateRunIterationDirs` already rolls back its own `renameSync`/`cpSync` failure, but it had no way to be undone after it returned successfully. `mutateState` can still throw (validation, `deriveCompass`, the atomic write).

## Goals / Non-Goals

- Goals: the rotation exposes an undo; the caller invokes it when the state commit fails; a failed rerun leaves no residue.
- Non-Goals: no change to the collision preflight or the state schema.

## Decisions

- Return `{ history, undo }` instead of the history path: the only caller ignores the return value today, so the shape change is internal, and the undo closure keeps the moved/copied bookkeeping where it already lives.
- The caller rethrows the original error after undoing, so the operator sees the real cause (`G18`) rather than a wrapped `G20`.

## Alternatives

- Copy the rotation bookkeeping into `rerun.mjs` and undo there: rejected — the bookkeeping (`moved`, `copied`, `createdHistory`) is the rotation's own state.
- Pre-validate the compass before rotating: insufficient — `mutateState` also validates and writes atomically; a pre-check would still leave a window.

## Risks / Trade-offs

- If `undo` itself throws (e.g. a rename fails), the original error is masked; the closure is best-effort in the same shape as the pre-existing internal rollback.

## Migration Plan

- None.

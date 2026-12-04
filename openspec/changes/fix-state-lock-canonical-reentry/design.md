# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-511` | `withLock(realDir, () => withLock(linkDir, ...))` | `heldLocks` keyed on `path.resolve` missed symlink alias and self-deadlocked | `tests/lib/run/lock-internals.spec.mjs :: withLock re-enters through a symlink alias without self-deadlock` |

## Context

`packages/bizsim-pack/src/lib/state.mjs` serializes state and ledger writers via `withLock` using `heldLocks` for re-entry.

## Goals / Non-Goals

- Normalize `runDir` in `withLock` via `canonicalPath` (`lib/paths.mjs`) so symlink aliases share the same lock key and `.bsim.lock` path.
- Non-goals: altering external `.bsim.lock` reclaim rules or permitting symlinks inside case files.

## Decisions

Reuse `canonicalPath(runDir)` from `packages/bizsim-pack/src/lib/paths.mjs`, which safely resolves parent symlinks even when a leaf directory does not yet exist.

## Alternatives

- Ad-hoc `fs.realpathSync` inside `state.mjs`: rejected because `canonicalPath` already handles missing leaf directories and symlink cycle limits consistently across the pack.

## Risks / Trade-offs

none

## Migration Plan

none

## Open Questions

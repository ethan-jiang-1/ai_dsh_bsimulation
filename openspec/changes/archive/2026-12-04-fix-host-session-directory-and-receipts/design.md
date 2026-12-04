# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-477 | `workingDirectory.get(session)` returns `<ws>` | `sessionDirectoryOf` returns `<ws>` bypassing egress/HITL/trace | `tests/lib/host/host-directory.spec.mjs :: sessionDirectoryOf ignores non-run workingDirectory workspace and resolves owned run for egress and HITL` |
| BUG-509 | Dormant session log bound to `case-b` while `case-a` owns `sessionId` | `enterSession` returns `case-b` on `bind` for `case-a` | `tests/lib/host/host-workspace.spec.mjs :: dormant enterSession refuses mismatched persistedBound run instead of returning wrong case` |
| BUG-490 | Invalid `event.seq` or corrupt `state.json` on first file | `recordPresentEvent` throws and aborts remaining receipts | `tests/lib/host/host-receipt.spec.mjs :: recordPresentEvent isolates per-entry readState/makePresentReceipt errors without aborting remaining files` |

## Context

Deterministic software plane (`packages/bizsim-pack/src/index.js`, `src/host/workspace.mjs`, `src/host/receipts.mjs`) using DSH `workingDirectory`, `sessionQuery`, and `session/event` host hooks.

## Goals / Non-Goals

- Goals: eliminate duplicated unvalidated directory resolution in `sessionDirectoryOf` by delegating solely to `resolveRunForSession`; refuse dormant bind when `persistedBound` points to a different run; isolate `readState` and `makePresentReceipt` failures per entry in `recordPresentEvent`.
- Non-Goals: editing `vendor/dsh/`, altering `resolveRunForSession` multi-run refusal semantics.

## Decisions

- Delete the duplicate `service.get(session)` early return in `sessionDirectoryOf` (`src/index.js`) so `resolveRunForSession` is the sole authority for resolving `workingDirectory` (when `isRunDir`) -> `sessionOwnerOf` -> single run.
- In `enterSession` (`src/host/workspace.mjs`), restrict dormant owner fallback to `persistedCanon === null && mode === 'bind' && check.owner === sessionId`.
- In `recordPresentEvent` (`src/host/receipts.mjs`), place `readState` and `makePresentReceipt` inside the per-entry `try/catch` alongside `appendPresentReceipt`.

## Alternatives

- Checking `isRunDir` inline inside `sessionDirectoryOf` instead of delegating to `resolveRunForSession`: rejected because it keeps a duplicate copy of the directory resolution logic and misses `sessionOwnerOf` / single-run fallback.

## Risks / Trade-offs

- Synthetic test fixtures passing non-existent paths like `'/service/run'` to `sessionDirectoryOf` no longer match `isRunDir`; updated `host-directory.spec.mjs` to use a real `fixture()` run directory.

## Migration Plan

none

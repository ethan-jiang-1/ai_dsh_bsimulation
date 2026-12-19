# Design

## Context

- Checked rejected: R-019 (state.json single writer), R-020 (session binding must not overwrite foreign owners without takeover), R-023 (HITL); no new rejected route.
- This change confines itself to the takeover rollback path in `host/workspace.ts`.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-831 | takeover with `workingDirectory.set` throwing | `state.json` becomes `session_id:null`, revision +1 after the error | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: a failed takeover leaves the original state owner and revision unchanged |

## Goals / Non-Goals

- Goal: failed takeover returns an error and leaves the original state and CURRENT bytes/exact revision intact.
- Non-Goal: changing successful takeover semantics or other bind/view/reset failures.

## Decisions

1. **Snapshot rollback (`BUG-831`)**: in `enterSession`, after `validateEnterTarget`, snapshot `readState(run)` before calling `releaseOwnerForTakeover`; on `service.set` failure, call `writeStateAtomic(run, snapshot)` and `writeCurrent(run, snapshot)` before returning the error. This removes the null-owner revision-1 residue.
2. **Only takeover releases can be rolled back**: snapshot is set only inside the takeover branch, so no other path writes a stale snapshot.

## Alternatives

- Promote to openspec/rejected/: no (restores the existing session-enter effect contract)
- Alternative not chosen: moving `releaseOwnerForTakeover` after `service.set`; the session event handler would then see a foreign owner in state and refuse or corrupt the successful takeover path.

## Risks / Trade-offs

- Rollback uses `withLock` and restores the snapshot only when the state is exactly the null-owner revision+1 left by this takeover, so an interleaved state change is not overwritten.

## Migration Plan

none

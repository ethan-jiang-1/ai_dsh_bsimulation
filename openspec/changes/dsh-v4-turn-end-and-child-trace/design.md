# Design: dsh-v4-turn-end-and-child-trace

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-376 | DSH v4 `turn/end` with `data.reason.kind` in `error \| aborted \| max-tokens \| interrupted` | `trace` gate PASS, `aborted: 0`, frozen summary records `lastTurnOutcome: 'end'`, timeline detail empty | `tests/lib/evidence/trace.spec.mjs :: DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis` |
| BUG-378 | Child subagent crashes (`turn/end` error), stalls (no `turn/end`), or emits zero visible output | `trace` gate PASS and counts crashed/stalled child as fulfilling required worker role | `tests/lib/evidence/trace.spec.mjs :: trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles` |

## Context

In pinned `vendor/dsh/packages/core/session/src/types.ts::TurnEndReasonMap`, every turn closes with `type: "turn/end"` carrying `data.reason.kind`: `'completed' | 'aborted' | 'blocked' | 'error' | 'max-tokens' | 'interrupted' | 'forked'`. Previously, both `session-log.mjs` and `trajectory-diagnose.mjs` independently looked for nonexistent `turn/failed` and `turn/aborted` event types and treated every `turn/end` as completed; meanwhile `trace.mjs::childSessionsForRun` discarded child turn outcomes and `gates/trace.mjs::checkTrace` counted any readable child with a matching preset toward required roles.

Touched plane: deterministic software plane (session evidence parser, diagnosis analyzer, trace gate). No vendor edit.

## Goals / Non-Goals

- **Goals**:
  - One exported `classifyTurnEnd(type, data)` helper in `session-log.mjs` shared by `summarizeSessionLog`, `sessionTimeline`, and `trajectory-diagnose.mjs`.
  - Any non-completed DSH v4 `turn/end` sets `turnEnded = false`, `lastTurnOutcome = kind`, increments `aborted`, fails `checkTrace`, freezes honestly, and renders readable timeline detail (alongside `llm/retry` detail).
  - `childSessionsForRun` forwards `turnEnded`, `lastTurnOutcome`, `aborted`, and `hasAssistantText`; `checkTrace` fails crashed, stalled, or zero-output children and excludes them from satisfying required worker roles.
- **Non-Goals**:
  - Changing `cockpit/process.mjs::readSubagents` (`{ sessionId, mode, role, available }` stays pinned by `cockpit-documents.spec.mjs` to represent log openability).
  - Breaking minimal legacy fixtures that emit `{ type: 'turn/end' }` without `data.reason` or synthetic `turn/failed`/`turn/aborted`.

## Decisions

1. **Single-owner `classifyTurnEnd(type, data)` in `session-log.mjs`.** Eliminates duplicated turn-outcome parsing between `session-log.mjs` and `trajectory-diagnose.mjs`. Explicit `kind === 'completed'` or absent `reason` maps to `{ outcome: 'end', completed: true, aborted: false }`; any other `kind` (`error`, `aborted`, `blocked`, `max-tokens`, `interrupted`, `forked`) maps to `{ outcome: kind, completed: false, aborted: true }` with concise detail.
2. **Completed-turn + visible-output qualification for required child roles.** In `gates/trace.mjs::checkTrace`, each available child must satisfy `child.lastTurnOutcome === 'end'` and `child.hasAssistantText`; otherwise `checkTrace` records an error naming the child id, role, and failure mode and withholds that child's preset from `completedPresets`.

## Alternatives

- **Check child `turn/end` only inside `gates/trace.mjs` by re-reading logs**: duplicates session parsing and doubles I/O; forwarding the already-computed `summary` fields from `childSessionsForRun` keeps one pass and also surfaces non-completed status in `bsim trace`.
- **Mutate `detail.subagents` shape in `cockpit/process.mjs`**: breaks `tests/contracts/cockpit-documents.spec.mjs` which pins `{ sessionId, mode, role, available }` as log-existence metadata for ProcessTab jump buttons.

## Risks / Trade-offs

- Any test fixture creating child subagents without `assistant/message` or `turn/end` will now fail `checkTrace` by design; verified all 108 existing tests across `trace`, `session-log`, `trajectory-*`, `cockpit-documents`, `module-surface`, and `surface.e2e` pass.

## Migration Plan

none: additive fields on `childSessionsForRun` and strict DSH v4 `turn/end` classification matching upstream protocol.

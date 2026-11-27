# Design: deliverable-turn-card-dedup

## Context

In `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `DeliverableTurnCard` shares module-level `latestTurnBySession` and `turnListenersBySession` so only the highest-`seq` turn renders `.bsim-turn-card`. Mutating `latestTurnBySession[sid]` during render caused `useEffect` to skip notifying earlier instances.

## Goals / Non-Goals

- **Goal**: Advance `latestTurnBySession[sid]` and notify prior mounted turn listeners inside `useEffect` so earlier turn cards hide once a later turn commits.
- **Non-Goal**: Do not alter `CaseProgressDock`, `SessionHeaderChip`, or backend projection payloads.

## Decisions

Move `latestTurnBySession[sid]` updates exclusively into `React.useEffect`, subscribe the instance listener after notifying existing listeners, and keep render pure (`if (sid && seq < (latestTurnBySession[sid] || 0)) return null;`).

## Alternatives

Tracking a second `notifiedTurnBySession` map alongside render-time mutation was rejected as redundant mutable state when commit-phase `useEffect` already preserves render purity and notifies Turn 1 immediately upon Turn 2 mount.

## Risks / Trade-offs

- Prior turn hides immediately after Turn 2 commits (one commit tick later) rather than mid-render; this matches React concurrency rules and avoids torn state.

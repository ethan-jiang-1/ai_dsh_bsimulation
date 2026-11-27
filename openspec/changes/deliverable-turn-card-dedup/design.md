# Design: deliverable-turn-card-dedup

## Context

In `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `DeliverableTurnCard` shares a module-level map `latestTurnBySession` and subscriber table `turnListenersBySession` so only the highest-`seq` turn in a session renders `.bsim-turn-card`.

## Root Cause

Line 244 updated `latestTurnBySession[sid] = seq` directly in the render body before `React.useEffect` committed. In React's render-then-commit lifecycle, the newer turn's render set `latestTurnBySession[sid]` to `2`, so when its `useEffect` ran immediately after, `seq > (latestTurnBySession[sid] || 0)` (`2 > 2`) was `false` and `turnListenersBySession[sid]` was never notified to re-render Turn 1.

## Decision

Move `latestTurnBySession[sid]` advancement exclusively into `React.useEffect`:
1. During render, only read `latestTurnBySession[sid]` (`if (sid && seq < (latestTurnBySession[sid] || 0)) return null;`) with no side-effect writes.
2. In `useEffect`, subscribe the current instance to `turnListenersBySession[sid]`, and when `sid && seq > (latestTurnBySession[sid] || 0)`, update `latestTurnBySession[sid] = seq` and invoke prior listeners (iterating over a snapshot so listener array changes stay safe).

## Alternatives Considered

- Tracking a second `notifiedTurnBySession` map alongside render mutation: rejected as redundant shared mutable state when a single commit-phase update in `useEffect` already satisfies React's concurrent-safe rendering model and triggers Turn 1 re-render synchronously after commit.

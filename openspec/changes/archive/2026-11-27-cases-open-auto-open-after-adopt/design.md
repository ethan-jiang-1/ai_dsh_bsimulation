# Design: cases-open-auto-open-after-adopt

## Context

In `vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts`, `sidebarRight.mounted` (`sessions.onScreen`) updates synchronously when `uiWorkspace.openSession(sessionId)` runs, whereas `this.adopted.set(sessionId, ...)` runs asynchronously after React mounts the session view. Calling `sidebarRight.openTab(...)` before `adopt(sessionId)` throws `'sidebarRight: no session surface is mounted'`.

## Goals / Non-Goals

- **Goal**: Never mark `autoOpenedSessions[sessionId]` before `sidebarRight.openTab` succeeds, and retry with bounded timers while `mounted` points to `sessionId` until `adopt` finishes.
- **Non-Goal**: Do not modify `vendor/dsh` and do not re-open the sidebar once `openTab` has succeeded once for that session.

## Decisions

Extract `tryAutoOpenCockpitTab(sidebarRight, sessionId)` in `store.mjs` so both `triggerAutoOpenWhenMounted` (`actions.mjs`) and `useOneShotAutoOpen` (`ambient.mjs`) share one guarded call-and-mark path: `markAutoOpenedSession(sessionId)` executes strictly after `sidebarRight.openTab` returns without throwing. When it throws while `mounted.getSnapshot() === sessionId`, bounded `setTimeout` backoff (`[20, 50, 100, 200, 400, 800]` ms in `actions.mjs`; `[20, 60, 150, 350, 700]` ms in `ambient.mjs`) retries until `openTab` succeeds, `mounted` leaves `sessionId`, or attempts exhaust.

## Alternatives

Replicating separate `try/catch` and `markAutoOpenedSession` calls in both `actions.mjs` and `ambient.mjs` was rejected to avoid drift; fixing only `actions.mjs` without fixing `useOneShotAutoOpen` was rejected because `CaseProgressDock` would still consume the shared token on an early throw.

## Risks / Trade-offs

- Bounded retry timers stop after ~1.5s if the host surface never mounts, avoiding unbounded background timers while comfortably covering React panel switch delays.

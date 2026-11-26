# Design: ambient-sidebar-reactive-cache

## Context

Sidebar rows (`SessionRowMark`, `SessionRowHover`) often mount before any projection has been fetched for a newly created or newly bound session. Because `getCachedProjection(sessionId)` is an unsubscribed lookup into `passiveBySession`, late updates in `load()` or `useCases()` never re-render already-mounted row components.

## Goals / Non-Goals

- Goals:
  - Notify mounted `SessionRowMark` and `SessionRowHover` components when `passiveBySession` changes (per `sessionId` or store reset).
  - Keep read-only zero-fetch behavior for sidebar rows: subscribers read cached `passiveBySession[sessionId]` only.
  - Keep silent `null` output for non-BizSim / `noCase` sessions.
- Non-Goals:
  - Do not trigger `/bizsim/projection` requests from `SessionRowMark` or `SessionRowHover`.

## Decisions

- Add a lightweight `passiveListeners` map keyed by `sessionId` (or listener list) plus `usePassiveProjection(sessionId)` in `packages/bizsim-pack/src/client/store.mjs`.
- Call `notifyPassive(sid)` inside `load()` when setting `passiveBySession[sid]` and in `useCases()` when pre-populating missing entries from case rows, and clear/notify on `resetStore()`.
- Update `SessionRowMark` and `SessionRowHover` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` to use `usePassiveProjection(props.sessionId)`.

## Alternatives

- Re-subscribing every sidebar row to full `useProjection(cwdKey(...))`: rejected because it would trigger N+1 polling HTTP requests across historical sessions.

## Risks / Trade-offs

- Keyed listener lookup ensures updates for one `sessionId` only wake components mounted for that `sessionId` (plus global reset).

## Migration Plan

- Land store hook + consumer hook together, rebuild `client.js`, verify existing and new contract suites.

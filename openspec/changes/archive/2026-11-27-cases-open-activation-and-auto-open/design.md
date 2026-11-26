# Design: cases-open-activation-and-auto-open

## Context

`openItem` in `surfaces/cases.mjs` previously dropped `item.row.sessionId` and caused `openCase` to unconditionally create a brand-new blank session even when a live, non-blank linked session already owned the case. Blank sessions stay in DSH's `hero` phase where conversation slots do not mount, stranding the user. Additionally, `autoOpenedSessions` lived inside `ambient.mjs`, preventing `openCase` and `CaseProgressDock` from coordinating one-shot auto-open state cleanly.

## Goals / Non-Goals

- Goals:
  - Reuse an unarchived, non-blank linked session (`summary.blank === false`) when `options.sessionId` resolves to one, opening it via `uiWorkspace.openSession(linkedId)` without disturbing `state.session_id` or creating stray blank viewers.
  - Keep existing transient-viewer (`mode: 'view'`) and `mode: 'bind'` creation paths unchanged when no live non-blank linked session is passed/available.
  - Activate the right-sidebar `BizSim` brief tab (`sidebarRight.openTab(KIND, { params: { section: 'brief' } })`) on case open while marking `autoOpenedSessions` in `store.mjs`.
  - Mount `useOneShotAutoOpen` in `CaseProgressDock` alongside `SessionHeaderChip`.
- Non-Goals:
  - Do not edit `vendor/dsh`.

## Decisions

- Store `autoOpenedSessions` in `store.mjs` (`hasAutoOpenedSession`, `markAutoOpenedSession`, cleared in `resetStore`) so both `surfaces/actions.mjs` and `surfaces/ambient.mjs` read/write the same one-shot state (respecting `tools/build/client.mjs` concatenation order where `store.mjs` precedes both).
- Check `isLiveNonBlankLinkedSession(sessions, listed, options)` inside `openCase`: only reuse when `options.view === true && options.sessionId` exists in `sessions.list.byId` with `blank === false` and is not in `listed.archivedSessionIds`.

## Alternatives

- Always passing a synthetic initial prompt into a new viewer session: rejected because `Cases` viewer sessions shouldn't auto-send user prompts or pollute conversation history.

## Risks / Trade-offs

- If an owned case's session was deleted, archived, or never ran a turn (`blank !== false`), `openCase` gracefully falls back to creating the transient viewer session and still triggers right-sidebar `openTab`.

## Migration Plan

- Land shared tracker in `store.mjs`, update `actions.mjs`, `cases.mjs`, `ambient.mjs`, rebuild `client.js`, run all client contracts.

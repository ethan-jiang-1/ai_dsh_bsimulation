# Design: process-closed-summary-and-subagent-availability

## Context

`buildProcessDetail` derives per-phase summaries in `summaryOf` and subagent rows in `readSubagents`. Unclosed runs with stale/draft `deliverables/FINAL.md` showed `closedDelivered` alongside `pending` stage, and missing `state.subagents` entries opened blank `subagentchat://` tabs in DSH.

## Goals / Non-Goals

- **Goal**: Gate `closedDelivered` on `phase.state !== 'pending'`, report `available: boolean` per subagent entry, render `available === false` as disabled with bilingual copy, and annotate `session-log.mjs` catches for `document-only`.
- **Non-Goal**: Do not break `closedDelivered` when `state.phase === 'closed'` (including when a prior gate had failed or `status === 'blocked'`).

## Decisions

1. In `process.mjs`, update `case 'closed'` to `phase.state !== 'pending' && present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' }`.
2. Export `hasSessionLog(sessionId, { sessionsDir })` in `lib/session-log.mjs` (reusing `findSessionDir` + `resolveSessionLog`, which enforces `insidePath` containment) and set `available: true` on `listChildSubagents` rows and `available: hasSessionLog(...)` on `state.subagents` rows.
3. Add bilingual `process.subagentUnavailable` and render `disabled: true` without an `openResource` click handler in `surfaces/process.mjs` whenever `sub.available === false`.

## Alternatives

Hiding unavailable subagents completely was rejected because operators still benefit from seeing recorded child subagent roles alongside an explicit "Transcript unavailable" status rather than silent omission.

## Risks / Trade-offs

- Calls without `DSH_HOME`/`sessionsDir` report `available: false` for unverified `state.subagents` ids; unit mocks supplying `available: undefined` directly to `processDocument` stay clickable (`!== false`).

# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-574` | Start new simulation while blank case viewer is mounted (`mainView > 0` or missing from `viewSessions`) | Reused blank viewer session keeps `workingDirectory=<ws>/runs/<case>` | `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-574: new session from a case viewer starts on the project workspace, not the case run` |
| `BUG-583` | Double/concurrent `openCase` clicks completing out of order | Slower earlier open calls `activateCaseSession` last, switching to wrong case | `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-583: a stale case open cannot activate over the latest one` |
| `BUG-591` | Blank read-only viewer composer receives user input | Message sent into blank viewer flips `blank=false` on case `workingDirectory` | `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-591: a read-only case viewer locks the composer via conversation.blocks until retired or non-blank` |
| `BUG-592` | Pending non-blocked HITL opened in blank viewer (dead linked session) | Only "New simulation" shown; user has no continuation entry for pending HITL | `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-592: a pending HITL with a dead linked session offers a way to open and answer it` |
| `BUG-593` | `CaseCard` renders row with dead/archived/blank `sessionId` | Card shows `cases.linked` ("会话已挂接") while open falls back to read-only viewer | `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-593: a dead linked session is not labelled linked in Cases` |

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`) and `openspec/rejected/run.md` (`R-019`..`R-031`):
  - `R-020`: never hijack `state.session_id`; read-only viewer stays `mode: view`; continuation creates a fresh workspace Lead session.
  - `R-037` / `R-045`: never scan or hardcode `runs/` path literals inside the client bundle (`workingDirectory !== cwd` checks inequality without referencing `runs/`).
  - `R-041`: optional DSH services (`conversation`, `uiWorkspace`) resolved lazily via `ctx.get(...)` / nested `ctx.inject(...)`.
- Touched planes: deterministic host & client plugin plane (`host/workspace.mjs`, `src/client/**`).

## Goals / Non-Goals

- Goal: Guarantee workspace clean-slate on new simulations, monotonic open generation on `openCase`, DSH native composer blocking on blank case viewers, unified live/stale liveness verdicts, and recoverable draft-prefilled session entry for pending HITL cases whose linked session died.
- Non-Goal: Patching `vendor/dsh` `createInWorkspace`, auto-sending prompts without user confirmation, or mutating `state.json` from the cockpit client.

## Decisions

- Use DSH's official `ctx.get('conversation')?.blocks?.set(sessionId, { reason })` (cleared via `undefined` on live transition or plugin `dispose()`) rather than DOM overlays (`R-038`).
- Extend `enterSession` (`host/workspace.mjs`) with `mode: 'reset'` rather than deleting session logs, resetting live `agent` `workingDirectory` cleanly back to the project workspace and refusing run directories.
- Share `isLinkedSessionLive` and `sessionLivenessOf` in `packages/bizsim-pack/src/client/cases.mjs` across `CaseCard` and `actions.mjs::openCase` so UI badge and click behavior agree whenever `sessions.list` is loaded.
- Guard `resetLandedSessionIfNeeded` inside `wrapUiWorkspace` strictly on `boundElsewhere || viewSessions[sessionId]` so ordinary unretired/clean new sessions issue zero extra `/bizsim/session/enter` requests (`BUG-557` whole-client parity preserved).

## Alternatives

- Intercepting `conversation.send` inside BizSim client or hiding the composer via CSS: rejected (`R-038`, bypasses DSH `ComposerBlockRegistry` focus/queue contracts).
- Mutating `state.session_id` from cockpit resume CTA: rejected (`R-020` / `R-037` write-boundary violation).
- Promote to openspec/rejected/: no (conforms to existing cockpit/ui and R-020/R-037/R-038/R-041 guardrails)

## Risks / Trade-offs

- If `sessions.list` snapshot in an isolated legacy test stub lacks `ids` and has an empty `byId: {}` with no `archivedSessionIds`, `sessionLivenessOf` treats the snapshot as unpopulated and preserves `row.session === 'linked'`; in real DSH, `sessions.list` always carries `ids: [...]`.

## Migration Plan

- none

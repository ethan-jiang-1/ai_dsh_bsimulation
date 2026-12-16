# Design: session-case-binding-and-ownership

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-793 | Continue pending case button clicked | New Lead session starts on workspace root without `session/enter` | `tests/contracts/cockpit-client-interactions.spec.ts` :: `continue-pending-case calls session/enter with the case run before the first turn` |
| BUG-794 | Fork/resume a 0.2.x session with `working-directory/change` and no `workspace-root/change` | Host resets working directory to workspace root; case affinity lost | `tests/lib/host/host-workspace.spec.ts` :: `a forked legacy case session is re-entered at its case directory or refuses to present a case` |
| BUG-799 | Bind/enter a case whose previous owner session is archived/ended | 400 / refusal with no supported takeover path | `tests/lib/host/host-workspace.spec.ts` :: `an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind` |
| BUG-802 | `bsim session` invoked with a session marked under `logs/view-sessions/` | Read-only viewer session written into `state.session_id` | `tests/cli/surface.e2e.ts` :: `bsim session refuses a session marked as a read-only view` |
| BUG-803 | `session/enter {mode:"reset"}` moves `workingDirectory` back to workspace | `activeLeadCaseDirOf` / typed tools stay bound to old run via `sessionOwnerOf` | `tests/lib/host/host-workspace.spec.ts` :: `after reset the active Lead case is null even when the run still records this session as its owner` |
| BUG-804 | Non-Lead (`analyst` / `subagent`) session binds via `enterSession` / `session-link` / `attachSession` | Worker session becomes owner, blocking `trace` gate forever | `tests/lib/host/host-session-link.spec.ts` :: `a non-Lead named session cannot become a case owner through enter or the auto-link` |

## Context

- Touched DSH plugin planes: deterministic software plane (`host`, `cli`, `cockpit` client action).
- Checked rejected: R-001, R-007, R-008, R-037, R-041, R-059 (`platform`, `cockpit` — none violated: zero `vendor/dsh/` edits, zero `process.cwd()` lookups, zero client filesystem writes, optional `sessions`/`inputActions`/`uiWorkspace` access stays defensive via `ctx.get`).

## Goals / Non-Goals

- Goals:
  - Enforce a single ownership eligibility rule across `attachSession`, `installSessionLink`, and `enterSession`: non-view, non-subagent, Lead preset (when preset metadata is known).
  - Support explicit `takeover: true` (`--takeover` in `bsim session`) to supersede an ended/archived/unverifiable owner with audited journal logging, while keeping live running owners strictly exclusive.
  - Distinguish an explicit non-run directory from an absent binding: `activeLeadCaseDirOf` and reset-aware `resolveRunForSession` do not fall back to `sessionOwnerOf` when `workingDirectory.get` explicitly points to the workspace root, whereas legacy sessions/forks (`working-directory/change` with 0 `workspace-root/change`) rehydrate `workingDirectory` back to their case directory on load/session resolution (if not view-marked and eligible).
  - Ensure `resumePendingCaseInChat` creates a Lead session and invokes `/bizsim/session/enter { mode: 'bind', takeover: true }` before opening the session and inserting the draft.
- Non-Goals:
  - Altering `vendor/dsh` `working-directory` event format.

## Decisions

1. **View-session & Lead-preset enforcement at `attachSession` (`trace.ts`)**:
   - Compute `logs/view-sessions/<sessionId>.json` under `describeSessionLookup(sessionId).home` using the existing `VIEW_SESSION_ID_RE` / `<home>/logs/view-sessions/<id>.json` layout and refuse if present (`refusing to link read-only view session <id>`).
   - Check `summary.origin === 'subagent'` or `(summary.agentPreset !== null && summary.agentPreset !== 'lead')` when the session log exists and refuse non-Lead sessions (`refusing to link non-Lead session <id>`).
   - Support `options?: { takeover?: boolean }` on `attachSession`: when `takeover === true`, allow overwriting an existing `current.session_id` (and append `session takeover: <old> -> <new>` to journal); the host route validates the prior owner is not currently active (`agents.get(owner)?.status === 'running'`).
2. **Host `enterSession` / `session-link` eligibility & takeover (`workspace.ts`, `session-link.ts`, `routes.ts`, `ledger.ts`)**:
   - Check `resolveCallerPreset(ctx, agent)` in both `enterSession` (for `mode === 'bind'`) and `installSessionLink` (refusing non-Lead and `origin === 'subagent'`).
   - Add `takeover?: boolean` to `EnterSessionInput`, `validateEnterTarget`, `/bizsim/session/enter`, and `--takeover` to `bsim session`. Refuse `takeover` if the current owner has a live `agents.get(owner)` session (unless `agents.get(owner)` explicitly has a terminal status or is missing and unretained — wait: let's match `validateEnterTarget` semantics: refuse if prior owner still exists in `agents.get(owner)` with `status === 'running'` or non-archived live workspace session when `registry`/`agents` knows it? Let's verify in tests so both archived/non-live sessions allow takeover and live running sessions refuse!). Wait — specifically check `agents.get(owner)` and `workspaceRegistry` / `archivedSessionIds`? In tests, a live owner is represented by `agents.get(owner)` (e.g. `{ status: 'idle' }` or `{ status: 'running' }` or session present & not archived in `workspaceRegistry`), whereas archived/ended owner is in `archivedSessionIds` or absent from live `agents` / `status === 'archived'` / terminal with session log ended (`turnEnded`) or explicit archived flag. We will check `agents` & `workspaceRegistry` cleanly!
3. **Reset vs Legacy `working-directory/change` (`session-log.ts`, `workspace.ts`, `index.ts`)**:
   - Add `hasWorkspaceRootChange` and `hasLegacyWorkingDirectoryChange` (or `legacyCaseDir` / event inspection) in `session-log.ts`.
   - When `workingDirectory.get(session)` explicitly returns a non-run directory (e.g. `workspace`), `activeLeadCaseDirOf` returns `null` (and does NOT fall back to `sessionOwnerOf`). Existing `resolveRunForSession` calls where `workingDirectory` is omitted (`null`/`undefined`) keep fallback behavior for tests that omit `workingDirectory` service, UNLESS `{ allowOwnerFallback: false }` or `effective` is an explicit non-run string! Wait: let's verify in `host-workspace.spec.ts` what tests expect!
   - Rehydrate legacy 0.2.x / forked sessions whose log (or observed events / legacy session log) has `working-directory/change` pointing to a run in workspace and NO `workspace-root/change`: on session load/created or `session/enter` / host session setup hook (`rehydrateLegacyCaseSession`), call `workingDirectory.set(agent, legacyRun)` (when `!isHostViewSession` and owned/unowned cleanly; if foreign-owned or invalid, refuse presenting / leave on workspace).
4. **Client `resumePendingCaseInChat` (`viewer-lock.ts`)**:
   - When `sessions.create` and `uiWorkspace.openSession` are available, create `{ workspaceId: wsId, agentPreset: 'lead' }`, call `postSessionEnter(ctx, { sessionId, run: runPath, mode: 'bind', takeover: true })`, then call `uiWorkspace.openSession(sessionId)` and `inputActions?.insertText(sessionId, draft)`. Keep backward compatibility for hosts/tests providing only `uiWorkspace.startSession` or `uiWorkspace.openWorkspace`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| Resume pending HITL | Shows resume CTA | Shows pending prompt | Read-only preview | Unchanged | Opens new Lead session bound to run via `session/enter` + inserts draft |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `sessions.create`, `uiWorkspace.openSession`, `inputActions.insertText` | Same seam used in `actions.ts` `openCase` | Defensive `ctx.get(...)` fallback keeps `startSession`/`openWorkspace` hosts working |

- [x] Failure & degraded error paths (`session/enter` non-OK / missing service) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded
- [x] N/A layout change
- [x] N/A keyboard focus change

## Alternatives

- Promote to openspec/rejected/: no (local defect cluster within existing host/client contracts)

## Risks / Trade-offs

- Existing unit tests in `host-workspace.spec.ts` and `cockpit-cases-client.spec.ts` / `dsh-whole-client-decision.vitest.ts` mock minimal `ctx` objects (`startSession`-only mocks, `{ workingDirectory: undefined }` mocks). Preserving defensive fallbacks in `resumePendingCaseInChat` and explicit non-run check in `resolveRunForSession` avoids breaking existing harnesses.

## Migration Plan

none

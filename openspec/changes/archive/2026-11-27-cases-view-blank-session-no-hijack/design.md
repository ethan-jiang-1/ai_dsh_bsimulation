# Design: cases-view-blank-session-no-hijack

## Context

`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` (`startSession` -> `openWorkspace` -> `connectBlank` -> `createInWorkspace`) reuses the first session satisfying `summary.blank && summary.cwd === workspace.path && workspace.sessionIds.includes(id) && !archived.includes(id)`. When `openCase` opens a foreign-linked run in `mode: 'view'`, it creates a workspace session and sets its `workingDirectory` to the run directory, so the viewer remains `blank === true` and `header.cwd === workspace.path`.

## Goals / Non-Goals

- **Goal**: Retire any blank run-bound viewer session in the workspace right before `uiWorkspace.openWorkspace` scans `sessions.list` for blank reuse, without adding an 8th HTTP route or breaking `Cases -> Current` (`J19`) while browsing a case.
- **Non-Goal**: Do not archive non-blank sessions, session owners, or blank sessions that are not bound to a run directory, and do not edit `vendor/dsh`.

## Decisions

1. Extend existing `/bizsim/session/enter` (`routes.mjs` + `enterSession` in `host/workspace.mjs`) with `mode: 'retire'`, accepting `{ mode: 'retire', workspace, candidates }` and delegating directly to `retirePriorViewers(ctx, { workspace, keep: null, candidates })`.
2. Track `mode: 'view'` sessions in `actions.mjs` (`viewSessions`, reset on `onStoreReset`) and detect run-bound blanks via `summary.projectionValues?.workingDirectory !== workspace.path` as well.
3. Wrap `uiWorkspace.openWorkspace` inside `installViewerReuseGuard(ctx)` (registered in `registration.mjs`) so before `openWorkspace` runs `connectBlank` / `createInWorkspace`, `retireWorkspaceViewers` retires any matching candidates on both host (`/bizsim/session/enter`) and client (`workspaces.archiveSession`), restoring the original method on effect dispose.

## Alternatives

Retiring the viewer immediately after `openCase` opens it was rejected because archiving the currently displayed session triggers `clearArchivedCurrent()` / `clearMain()` in DSH `navigation.ts`. Rebuilding an 8th HTTP route was rejected to preserve the 7-route contract in `tests/contracts/readme-facts.spec.mjs`.

## Risks / Trade-offs

- Adds one preflight fetch on `uiWorkspace.openWorkspace` ONLY when a tracked or run-bound blank viewer candidate exists in the target workspace; ordinary New Session clicks with no viewer candidates incur zero network overhead.

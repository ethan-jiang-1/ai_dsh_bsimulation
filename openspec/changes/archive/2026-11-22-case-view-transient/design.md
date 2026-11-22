# Design

## Context

DSH's `createInWorkspace` reuses the first session where
`summary.blank && summary.cwd === workspace.path && workspace.sessionIds.includes(id)`.
The Cases page currently calls `sessions.create({ workspaceId })`, so the viewer is
a member and is reused while blank. Its effective working directory is the case,
so the reused session returns the old case.

## Goals / Non-Goals

Goal: a Cases-page viewer must not be a workspace blank, while the case remains
readable and ownership does not change. Non-goals: change DSH, fake a turn,
archive the viewer, or change the host's run resolver.

## Decisions

1. **Create the viewer by cwd, not workspace membership.** `sessions.create({ cwd:
   workspacePath })` gives the session the project `header.cwd` but does not add it
   to `workspace.sessionIds`. DSH's reuse predicate skips it; the main view still
   opens it by id.
2. **Keep the existing view binding.** `enterSession` still sets the effective
   working directory with `mode: view`; `state.session_id` is untouched.
3. **Pass the workspace path explicitly.** `cases.mjs` has the row's
   `item.workspace.path`; `openCase` accepts `workspacePath` and falls back to
   `workspaceId` only when no path is available (tests/legacy callers).
4. **Guard the flow at the client boundary.** The regression asserts the create
   options carry `cwd` and no `workspaceId`, and the surface passes the path.

## Alternatives

- **Open the owner session** (lost): the owner is missing in copied/fixture runs and
  the behavior would change more than the view entry.
- **Archive the viewer** (lost): `archiveSession` clears the main view when it is
  current; the case would close.
- **Run-cwd viewer** (lost): it would collide with the legacy cwd-is-run rule and
  detach the session from the project workspace anyway.
- **Synthetic turn** (lost): it would forge session history and desync the agent
  loop's turn counter.

## Risks / Trade-offs

- The viewer is not in the workspace session tree; the Cases page is its entry. The
  main view and right-sidebar tabs still render it.
- A pre-existing blank viewer created by the old code can still be reused once;
  after this change no new viewer is a workspace member.
- The `workspacePath` fallback preserves old callers but does not fix them; the
  production surface always passes the path.

## Migration Plan

Forward-only client change; no stored state migration.

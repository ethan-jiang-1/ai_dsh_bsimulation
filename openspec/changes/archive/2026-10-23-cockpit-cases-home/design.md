# Design

## Context

- C2's cockpit is one-run by contract: the sidebar Brief and the Decision view
  share one projection and never scan `runs/`.
- The DSH left sidebar already lists Workspaces, but only as names; a user cannot
  see the BizSim question/phase without opening each case.
- Public client services (spike):
  - `workspaces.list.getSnapshot()` → `WorkspaceSnapshot.items: WorkspaceView[]`
    (`workspaceId`, `path`, `title`, `sessionIds`, `createdAt`, `updatedAt`).
  - `sessions.create({ workspaceId, cwd, agentPreset })` → `SessionId`.
  - `ctx.get('uiWorkspace')` → `openSession(id)`, `openWorkspace(id, before)`,
    `startSession(workspaceId?)`.
- The pack host has a read-only projection route pattern; a new bounded cases
  route fits it. The host owns filesystem reads; the browser does not.

## Goals / Non-Goals

Goals:

- A BizSim Cases page that lists run workspaces with question/phase/updated/
  readiness and opens a selected case in one click.
- No cockpit root scan; no second state writer; no vendor edit.
- A bounded host read of only the workspace paths the client posts.

Non-Goals:

- No cockpit mode switch; the one-run cockpit stays as is.
- No separate app/shell, no workspace creation/deletion, no case writes.
- No recursive `runs/` walk; no client filesystem access.

## Decisions

1. **A separate Cases page type.** Reuse `sidebarRightTabs` with a second page
   type (`BizSim Cases`), a second guide entry, and its own body. The cockpit page
   remains one-run and unchanged.
2. **Host projection from posted paths.** The client gets workspace paths from
   the DSH `workspaces` snapshot (host-provided) and posts at most 50 to
   `POST /bizsim/cases`. The host validates each is a run directory and reads
   `state.json`/`RUN.md`/`CURRENT.md`; no recursive walk, no writes.
3. **Public open path.** `ctx.sessions.create({ workspaceId, agentPreset: 'lead' })`
   then `ctx.get('uiWorkspace').openSession(sessionId)`. The DSH sidebar's own New
   Session uses the same service family.
4. **Join metadata client-side.** The host returns a per-path row; the client
   joins it to the workspace snapshot by `path`/`workspaceId`, so it can show the
   title and overlays without a second catalog.
5. **Fail visible.** A workspace that is not a run returns `isRun: false`; the
   page can show it as "not a run" or hide it. A route error shows a retry, not a
   blank page.

## Alternatives

- **Reuse the DSH Workspaces list only.** Rejected as the whole feature: no
  BizSim metadata; it remains the fallback for opening a workspace.
- **Client root scan.** Rejected: the C2 contract; the browser has no root
  authority.
- **A cockpit mode switch.** Rejected: mixes one-run projection state with a
  cross-run list; a separate page type keeps both contracts clear.
- **A separate cases app.** Rejected: a second shell; DSH-first.
- **Host lists `runs/` itself.** Rejected: the host would need a root policy; the
  client already has the workspace paths, so the bounded posted-path read is
  narrower.

## Risks / Trade-offs

- **A workspace with no run state** appears in the DSH list; the page marks it
  "not a run" instead of hiding a real directory.
- **The cases list is only as current as the workspace snapshot and the posted
  paths;** a newly created case may need a refresh. The page can offer a refresh.
- **Opening a case starts a Lead session;** the user can choose an existing
  session from the workspace's session list instead. The page's Open is a
  convenience, not the only path.
- **Bounded paths**: 50 is a UI bound, not a security boundary; the host still
  validates every path is a run directory and reads no other files.

## Migration Plan

None. A new route and a new client page; the cockpit projection/view/tab and run
bundles are unchanged.

# Design

## Context

D89 fixed the data plane: a run lives at `<workspace>/runs/case-<slug>/`; the
workspace is the user's project; the profile is a launch composition. The Host
already has `enterSession` (`POST /bizsim/session/enter`) and
`resolveRunForSession` (binding → legacy cwd → single run). But the real client
path still does `workspaces.create({ path: created.casePath })` and opens the
session on the run. The Host binding is therefore never used, `header.cwd` is
the run, and the sandbox write root stops at the run. The cockpit spec still
describes the run as the session workspace, so the implementation is consistent
with the stale contract, not with the product.

## Goals / Non-Goals

- Goal: one session identity — `header.cwd` = project workspace; effective
  working directory = run; one explicit binding.
- Goal: the Cases home is project-shaped: one row per project workspace, its
  runs inside; a run is never a project.
- Goal: the page can read the startup workspace recorded by `bsim setup` and
  use it for onboarding without a second product store.
- Goal: old cwd-is-run sessions are rejected with an actionable migration
  message; no compatibility branch.
- Non-goal: trace/link writes and CLI discovery (change 2); install/profile
  read-back, README/manual/data card (change 3); run protocol/gate/PEV changes.

## Decisions

1. **Session creation**: use the project workspace id (`sessions.create({
   workspaceId, agentPreset: 'lead' })`), never the run path. If the project is
   not registered yet, register the project (idempotent `workspaces.create({
   path: workspace })`), not the run.
2. **Binding**: after create/open, call `POST /bizsim/session/enter { sessionId,
   run }`; the Host uses `ctx.agents.get` and `workingDirectory.set`. The client
   opens the session only after the binding response.
3. **Cases home**: the host `/bizsim/cases` accepts project paths and returns
   the project's `runs/` rows. A registry row whose path is a run is not a
   project; it is ignored (or labeled legacy) and never used to create a
   session. The browser still does not scan `runs/`.
4. **Startup workspace**: `GET /bizsim/workspace` returns
   `{ workspace: <path> | null, source: 'env' | 'setup' | null }`; it reads
   `BSIM_WORKSPACE` then `setup.json#profiles.<p>.workspace.path`. It writes
   nothing. The client fetches it before showing the picker; a cancel writes
   nothing.
5. **Old sessions**: `resolveRunForSession` accepts an explicit binding, then
   the single run under the session's workspace. A session whose header cwd is
   a run gets `error: legacy-cwd-is-run; open a new session on the project`.
   This is a breaking change, approved by the user for 0.3.0.

## Alternatives

- **Keep run-as-workspace**: no client change, but the product capability stays
  confined to the run and the README claim remains false. Rejected.
- **Session with `cwd: workspace` but no DSH registration**: works for the
  sandbox, but the Cases home loses DSH grouping and must maintain a second
  project list. Kept as a fallback only if the client cannot register a project
  workspace.
- **Persist a product-owned `session → run` map**: a second authority that can
  drift from the working directory. Rejected; the binding + session log are the
  evidence.
- **Treat the run registry row as a project in the home**: preserves the old
  identity. Rejected.

## Risks / Trade-offs

- [Client API cannot create a session on the project] → fallback to `cwd:
  workspace` and a product-owned Cases list; do not register the run.
- [A project has multiple runs and no binding] → the Host errors and lists the
  runs; the client asks the user to pick one. Never "latest".
- [Binding request fails] → the session stays on the workspace; the client shows
  the error and does not claim a linked run.
- [Old session] → rejected with a migration message; no silent fallback.
- [Page probe unavailable] → the change records `[~]`; the contract/route tests
  are not a substitute for page evidence.

## Migration Plan

- New sessions only: project workspace + bound run. Old cwd-is-run sessions are
  rejected; users open a new session on the project. This is the 0.3.0 break the
  user approved ("no compatibility").
- No data migration in this change; the run stays where it is.
- Rollback: revert the client flow and the `/bizsim/workspace` route; the data
  plane does not change.

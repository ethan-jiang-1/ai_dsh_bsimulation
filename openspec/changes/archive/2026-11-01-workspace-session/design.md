# Design: workspace-session

## Context

P0 proved the seam: the agent is registered before `agent/created` is announced,
so `ctx.agents.get(sessionId)` is reliable right after `sessions.create`; `set`
validates the target and commits a `working-directory/change` event plus a model
notice. The host half today treats the session directory as the case, which is now
the workspace.

## Goals / Non-Goals

- Goal: one owner for "which run does this session belong to".
- Goal: every host consumer (HITL answerer, egress guard, receipt, session link,
  projection) resolves through that owner.
- Non-goal: client UI and onboarding (`workspace-entry`).
- Non-goal: a durable binding file; the working directory plus the single-run rule
  is enough.

## Decisions

1. **Bind through the public registry** (`agents.get`), not through an event
   hook, so creation ordering cannot drop the binding; `agent/created` stays as a
   retry for the rare unpublished case.
2. **The binding is not persisted separately.** The effective working directory
   is the record; on resume DSH restores it, and `ensure` falls back to the
   workspace if the run disappeared.
3. **Resolution order**: binding (or legacy cwd-is-run) → the single run in
   `<cwd>/runs` → error. Never "the latest run".
4. **The route validates containment** before calling `set`, so a client cannot
   move a session into another project.

## Alternatives

- Persist `session→run` in a JSON map: rejected — a second authority that can
  drift from the working directory and the log.
- Resolve on every request by scanning `runs/`: rejected for multi-run
  workspaces; it makes "which run" depend on directory order.

## Risks / Trade-offs

- [Run deleted between bind and first turn] → `set` fails; the route reports it
  and the session stays at the workspace (proved in P0's failure path design).
- [Two runs in one workspace, no binding] → the host errors instead of guessing;
  the entry change adds the picker.

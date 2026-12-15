# Design

## Context

- Checked rejected: R-001, R-003, R-004, R-008, R-011, R-014, R-019, R-059
- DSH 0.3.0's tools service (`packages/core/tools/src/index.ts`) has `register(tool)` only; per-Agent
  visibility is owned by an `AgentToolRegistry` whose `get(name, scope)`/`getAll(scope)` are queried by
  `ctx.tools.include(registry)`, with `set(agent, names)` called on lifecycle/condition events.
- `WebRoute.auth` defaults to `required`; the webserver runs `webserver/authorize` before route
  handlers, and `connection.admit(request)` returns `{ peer } | { rejection: 401 | 403 | 503 }`.
- The pack's host half uses structural service interfaces (no runtime `@deepseek-ai/*` imports), and
  the pack peer set is derived from mounted patch rows and client injects, so adding `dsh-tools` as a
  peer would fail the pack gate (`R-003` spirit).

## Goals / Non-Goals

- Goals: preserve the 0.2.2 observable contract — three BizSim typed tools visible/callable only for an
  active-case Lead Agent and denied fail-closed for everyone else, a bounded host case-entry operation
  replacing the removed model `working_directory` tool; read routes anonymous on localhost;
  write routes answer the host's admission decision and never write on refusal; tests/fixtures/docs match
  0.3.0.
- Non-goals: no new dependency or peer; no per-step `when` latency guarantee beyond event-driven
  recompute; no vendor edits; no new routes; no client write paths; no reimplementation of host auth.

## Decisions

- **Typed-tool visibility (D2)**: implement a structural registry in `typed-tools.ts` with a definition
  map and `WeakMap<object, ReadonlySet<string>>`; `get(name, scope)` returns undefined for a scope not
  granted that name, `getAll(scope)` filters by the scope set (unscoped returns all definitions); include
  it with `ctx.tools.include(registry)`. Recompute `set(agent, names)` from `isLeadActiveCase` on
  `agent/created`, on `session/event` for `working-directory/change`, `turn/start`, `turn/end`,
  `tool/result`, and `agent-preset/selected`, and once over `ctx.agents.list()` at load. When a lifecycle
  input is observed, look up the Agent via `ctx.agents.get(session.id)` (or `session.header.id`). Keep the
  existing `ctx.tools.guard()` denial (`BIZSIM_TOOL_ROLE_DENIED`) as the fail-closed fence; if `include` is
  unavailable, do not fall back to global `register` (that would leak visibility).
- **Case entry (D2b)**: DSH 0.3.0 removes the model `working_directory` tool and keeps only Host
  operations for changing a Session directory. Add `bizsim_enter_case` to the same structural registry,
  visible to a Lead session on a project workspace that has at least one run and not to read-only viewers;
  it validates that the target is a contained, non-symlink run bundle owned by this session or unowned,
  then calls the host `workingDirectory.set(agent, run)`. The guard allows it only for such a Lead session
  (or an active-case Lead) and keeps `BIZSIM_TOOL_ROLE_DENIED` for everyone else. The start skill uses it
  before `bsim session`; calc/state/check stay active-case only.
- **Routes (D3)**: `callerRefusal` reads `hostService(ctx, 'connection')` and calls `admit(req)`;
  `{ rejection }` maps to its status (401/403/503), `{ peer }` allows, missing service/method or an
  unexpected shape refuses 401. Read routes (`/bizsim/projection`, `/bizsim/final`, `/bizsim/cases`,
  `/bizsim/workspace`) register with `auth: 'anonymous'`; `/bizsim/run-settings` uses a synchronous
  `auth` selector that returns `required` for POST and `anonymous` for reads; write routes keep the
  webserver's default (`required`) and still run the handler-level `admit` as the final decision.
- **Client/test/fixture adaptation**: point the client contract at `ui-primitives/src/client/index.ts`,
  remove the two deleted host packages from expected-disabled lists/whole-client assembly, update React 19
  type assumptions, re-record the surface snapshot and page fixture, and update `docs/architecture/cockpit.md`.
- **D5**: keep the `AGENT_TEAM_PROFILE_BUNDLE` string match (string-only, retired host package no longer
  matches) and note the retirement in README comments; do not add `dsh-experimental-*` packages.

## Alternatives

- Keep `{ when }` and add `@deepseek-ai/dsh-tools` as a peer: rejected — `register(tool, { when })` is
  removed and the pack gate rejects a peer not mounted by the pack patch (`R-003` spirit).
- Declare all routes `anonymous` and rely only on the handler `admit`: rejected — a future missed handler
  would leave a write route open; keeping `required` on writes plus `admit` inside the handler gives two
  fences, while `auth: 'anonymous'` is only for reads.
- Rebuild the host client around `@deepseek-ai/dsh-tools/pipeline` runtime imports: rejected — violates the
  zero-runtime-dependency and structural-interface host contract.
- Promote to openspec/rejected/: no (the rejected alternatives are local to this change and already covered by R-001/R-003)

## Risks / Trade-offs

- Event-driven visibility can lag one step when state flips between events; the monotonic guard still
  rejects unauthorized calls, and `tool/result` plus turn boundaries recompute after the step.
- `ctx.agents.get(session.id)` may be absent in structural test fakes; the adapter falls back to
  `session.header.id` and safely skips unknown sessions.
- Route registration with `auth` changes the structural `CockpitWebServerLike` surface; tests use fakes
  that must accept the field (ignored at runtime by fakes).
- React 19 type changes may expose test-only typing issues; typecheck and whole-client suites must pass.
- Re-recording the page fixture requires a keyless host replay; the probe remains exploratory and the
  committed fixture is the pinned observation.

## Migration Plan

- Both changes share the 0.3.0 pin. Land change 1 (pack/distribution) and change 2 (host/cockpit) in
  order; no route or tool behavior changes for 0.2.2 clients because 0.2.2 is outside the new engine
  range. Rollback restores the previous tag and profile/tarball; 0.3.0 sessions are one-way.

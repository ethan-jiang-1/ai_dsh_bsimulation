# Design

## Context

The archived entry creates a case via `POST /bizsim/cases/new`, then registers a workspace and creates/opens a Lead session. `createCase()` checks target existence before calling `initRun()`, while its failure cleanup can recursively remove the final target; two concurrent same-slug calls can therefore let a loser delete the winner's completed case. The form currently exposes all run types and does not show the approved input/sensitivity/local-data boundary. The Client does not link the resulting session id to `state.session_id`. The existing `bsim session <case> --id <session>` writer verifies that a readable DSH log's cwd matches the case. DSH exposes `session/created` with a header that includes id and optional cwd, but the exact ordering/availability of the readable persisted log must be proven in a live profile.

## Goals / Non-Goals

**Goals**
- Keep one `/bizsim/cases/new` route and one case-state writer.
- Make the first-screen task Decision Review with approved preflight and data disclosure.
- Preserve the submitted question payload for the protocol owner.
- Make target creation exclusive and cleanup ownership-safe.
- Link only a verifiably matching Lead session; expose an actionable unlinked state otherwise.

**Non-Goals**
- Do not implement RUN/H0 question semantics or write a second question field; those belong to `bizsim-question-checkpoints`.
- Do not add another Host create route, client-side file writes, root scans, TTL deletion, or a second case/session authority.
- Do not modify DSH vendor code, hide/rearrange Host surfaces, or promise immediate session linking before evidence is available.

## Decisions

1. **Preflight stays at the existing entry.** Default to `decision_review`. Keep other run types only in an explicit advanced control if retained. Evaluate the approved intake/sensitivity matrix before POST. Declared secret blocks creation; restricted shows local-only/no-web notice; mixed tasks require explicit narrowing confirmation. Unsupported/professional advice boundaries use the approved matrix.
2. **Payload is forwarded, not interpreted as H0.** The Host route validates and passes question/BP/run type to the run-protocol initializer. Only `bizsim-question-checkpoints` decides persistence, confirmation, authorization, and pending status.
3. **Reserve before initialize.** Atomically create a per-slug reservation with exclusive `mkdir`/exclusive-create semantics. Only the request that acquired it may remove it. Initialize into owned staging; publish the final directory via atomic rename. A competing request fails on reservation/target occupancy and never performs recursive cleanup of the final target.
4. **Session linking is evidence-driven.** A public `session/created` handler receives the session header id/cwd. It verifies the case path and waits for/handles a readable log only through a bounded explicit retry/recovery path, then calls the existing `bsim session` writer. It never edits `state.json` directly. If the event lacks cwd or no readable log is available, retain the created case as unlinked and expose recovery; do not poll indefinitely or claim success. The exact event/log ordering must be confirmed by isolated live E2E before asserting immediate link.
5. **Post-create failure is not reported as case-create failure.** Once the case is atomically committed, workspace/session/link failure reports that the case exists and is unlinked, with retry/open-existing recovery that reuses that directory.

## Alternatives

- Check slug then clean the target on any failure: rejected because the check and write are racy and a loser can delete the winner's directory.
- Let each request create an empty final directory and infer ownership from its existence: rejected because existence does not prove which request owns it.
- Client writes `state.json`/session link: rejected because it creates a second state writer.
- Attach a session id without checking its cwd/log: rejected because publish/trace could attribute another workspace's execution to this case.
- Poll the session filesystem indefinitely or patch the DSH shell: rejected because it adds an unbounded hidden layer and violates Host ownership; use bounded event-driven verification and explicit recovery instead.

## Risks / Trade-offs

- [Session log timing] `session/created` may fire before a readable log is persisted. → Keep the case visibly unlinked, use one bounded retry tied to a later public session event/action, and verify in a live E2E; if the API cannot support this, record the exact Host gap rather than inventing a shell hook.
- [Reservation residue after process death] A process may terminate while holding a reservation. → Use an owner token and bounded stale-reservation recovery that cannot remove a committed case; test live/dead owners and races.
- [Preflight false positives] A policy classifier could reject a supported request. → Hard refusal only for explicit declared boundaries and deterministic file/sensitivity inputs; mixed requests require user confirmation.
- [Case exists but session setup fails] The manager may believe nothing was created. → Separate create success from link state and make retry reuse the case identity.

## Migration Plan

No case schema migration is introduced by this change. Existing cases/workspaces are unchanged. The route remains backward compatible for the existing request shape only where the required question and `decision_review` default are supplied; successful responses continue to return the existing case path/run id plus a link state. No automatic deletion or movement of cases occurs.
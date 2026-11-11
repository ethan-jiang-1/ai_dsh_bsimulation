# Design

## Context

`bsim trace` and the trace gate read the linked Lead log only. The run's child
sessions are discoverable through `findWorkspaceSessions`, but their headers
are not summarized; `session-log.mjs` also has a dead `team/member` preset
lookup. The composition change that follows needs child-header evidence before
it can require role faces.

## Goals / Non-Goals

- Goal: make child sessions visible in the trace projection and gate, with
  preset, depth, label, and an explicit unavailable/role-clone distinction.
- Goal: keep old runs and old logs passing; no state or bundle change.
- Non-goal: enforce the role set (owned by `worker-topology`), remove team,
  change the Lead face, or copy logs into the bundle.

## Decisions

- Extend `summarizeSessionLog` with `parentSession`, `origin`,
  `delegationDepth`, and `label`; these are read from the child's `session`
  header and `subagent/descriptor`.
- Extend `findWorkspaceSessions` to return the log/header fields it already
  reads, and add `childSessionsForRun(runDir, leadSessionId)` that filters by
  `parentSession` and `origin: subagent`.
- The trace gate returns `notes` for role-clone and unavailable children. A
  warning does not fail the gate in this change; the composition change adds
  the hard role-set requirement.
- `bsim trace --json`/`TRACE.md` include a `childSessions` array; the old
  `teamMembers` count remains for legacy logs but is no longer the evidence
  source.

## Alternatives

- Read child directories directly in the gate: duplicates `findWorkspaceSessions`
  and its workspace matching; rejected.
- Use the `team/member` event: it does not carry `agentPreset`; rejected (the
  current code is the proof).
- Copy child logs into the run bundle: violates the portable-run boundary;
  rejected.

## Risks / Trade-offs

- Child logs can live in another DSH home: the gate reports unavailable, not a
  pass. This is deliberate.
- A child can have a moved/renamed workspace: `parentSession` is the stable
  key; workspace filtering still applies.
- Legacy logs have no child sessions: the projection is empty, not a failure.

## Migration Plan

No data migration. Old runs simply gain a note when child logs are absent. The
worker change will make a full run's role-set check hard, using this evidence.

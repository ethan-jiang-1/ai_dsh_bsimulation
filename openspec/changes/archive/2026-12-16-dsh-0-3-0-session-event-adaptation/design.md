# Design

## Context

- Checked rejected: R-001, R-007, R-019, R-059
- DSH 0.3.0's `working-directory` service records every move as `workspace-root/change`; its README says
  `working-directory/change` events come only from earlier-release logs and are ignored by the 0.3.0 fold.
- This pack reads session logs for binding proof (`attachSession`/`bsim session`), trace provenance
  (`bsim check --gate trace`), host persisted-binding resolution, and the session-link trigger.
- The event payload keeps `data.cwd`; only the type name changed between the pinned 0.2.2-rc.5 and 0.3.0.

## Goals / Non-Goals

- Goals: 0.3.0 logs bind and pass trace; stored legacy logs keep working; one shared event-name predicate
  prevents future drift.
- Non-goals: no session format change or migration; no vendor edit; no change to owner, containment, or
  provenance rules beyond accepting the new event name.

## Decisions

- Add `isWorkingDirectoryChangeType(type)` in `lib/session-log.ts` accepting `workspace-root/change` and
  legacy `working-directory/change`; use it in `readSessionHeader(includeWorkingDirectory)`,
  `readSessionMeta`, host `lastWorkingDirectoryChange`, and trace-tail parsing. Add `workspace-root/change`
  to the host session-link trigger set and the typed-tool visibility event set.
- Update gate/trace diagnostics to name both the new event and legacy acceptance; update
  `docs/architecture/traces-and-feedback.md`.
- Tests add 0.3.0-shaped logs (`workspace-root/change`) for the trace gate, session summary, and host
  binding/link paths while keeping the legacy-event cases.

## Alternatives

- Replace `working-directory/change` with `workspace-root/change` everywhere and drop legacy support:
  rejected because stored logs and existing fixtures still rely on the old type and the upgrade promises
  readable stored Sessions.
- Rewrite stored logs to the new event name: rejected because session logs are host-owned immutability
  records and the pack must not mutate them.
- Promote to openspec/rejected/: no (this is a compatibility read path already covered by the acceptance of stored logs)

## Risks / Trade-offs

- A saved log may contain both event types; readers take the last matching event by order, matching the
  previous last-write semantics.
- Other host consumers that still scan only the legacy name remain host defects; this pack's surfaces are
  covered by the shared helper and tests.

## Migration Plan

- No persistent data migration: readers accept both event names. The 0.3.0 host writes only the new name;
  rolling back to 0.2.2 leaves 0.3.0 sessions unreadable by the older host as the host release notes state.

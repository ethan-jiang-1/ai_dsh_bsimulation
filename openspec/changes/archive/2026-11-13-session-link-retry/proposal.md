# Proposal: session-link-retry

## Why

The host `installSessionLink` treats "no run in the workspace yet" as "nothing to
link, and no later retry is useful" and adds the session to `settled`. But the
H0 path creates the case in the **same session after** the first turns, so a
later event can no longer auto-link. Observed defect:
[`BUG-023-session-link-settles-before-case`](../../../../_backlog/_archive/bugs/BUG-023-session-link-settles-before-case.md)
(P2). The explicit `bsim session` call in `start` normally masks it, but the
auto-link is the recovery path when that call is absent/failed.

## What Changes

- The host session link no longer settles a session merely because its workspace
  has no run; a later `session/event` retries and links a case created in that
  session.
- Successful links stay idempotent; owner refusals still warn and keep the run
  unlinked; a genuinely non-case session is simply re-resolved on events.
- Tests cover "no case at first event → case created → later event links".
- 明确不做：polling/timers in the host listener; changing the client bind
  predicate; re-linking a run owned by another session.

## Capabilities

### New Capabilities

- none: `host-boundary` owns the host session link.

### Modified Capabilities

- `host-boundary`: add the retry-after-case rule to the host session link.

## Impact

- Owner files: `src/host/session-link.mjs`,
  `tests/lib/host/host-session-link.test.mjs`.
- Compatibility: a session with no case still does not link; it just remains
  retryable. Successful links and owner refusals are unchanged.
- Acceptance: the new host-session-link test passes; `pnpm test` /
  `pnpm verify:fast` green.

## Decomposition

- source_issue: `BUG-023-session-link-settles-before-case`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one settle decision in one listener.
- not_split_because: the settle flag and the retry are the same event path.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `host-boundary` (host session link)
- seam: protocol
- bounded question: When may the host stop trying to auto-link a session?
- adjacent contracts: D119/D122 binding ownership; H0 case creation; `bsim
  session`.
- evidence seam: host-session-link fixture with a later case.
- not in scope: a host timer; client-side bind retry.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `installSessionLink` `settled` decision
- discovery entry: host `session/created` / `session/event`
- earliest capture layer: the host session event listener

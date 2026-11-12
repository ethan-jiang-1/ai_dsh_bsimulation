# Design

## Context

`installSessionLink` listens to `session/created` and `session/event`. It resolves
a run through `resolveRunForSession`, then calls `attachSession`. A `settled` set
avoids repeating successful links. The no-run branch also used `settled` under
the assumption that a session without a case never gets one. The H0 flow
contradicts that: the Lead creates the case after the first user turn.

## Goals / Non-Goals

- Goal: a session that had no case at its first event links when a case later
  appears in its workspace.
- Goal: no host timer/poll; the existing event stream is the retry signal.
- Goal: successful links remain idempotent and owner refusals remain warnings.
- Non-goal: retrying a session with no workspace or a legacy cwd-is-run header;
  those are not "case later" cases. They can stay settled or simply never link.
- Non-goal: changing the client bind path.

## Decisions

1. **Do not settle a no-run workspace.** Leave `settled` for successful links
   (and the existing attach-failure cleanup). The next event re-resolves; a run
   created later is found by the single-run/binding rule.
2. **Keep no-case events silent.** The no-run branch returns without warning;
   only `attachSession` failures warn. Re-resolving is cheap (a `runs/` read).
3. **Keep the owner guard from D122.** A later case owned by another session
   produces the existing pending warning and no state change.

## Alternatives

- **A host timer to retry**: adds lifecycle/timer ownership and a second retry
  mechanism; the session event stream is already the natural trigger.
- **Settle only after N events**: arbitrary and still misses a later H0.
- **Client-only recovery**: the host auto-link exists for the Cases entry and
  recovery; removing its later-case path keeps a silent gap.

## Risks / Trade-offs

- **Repeated resolution on every event for a case-less session**: one
  `runs/` directory read per event; acceptable and already bounded.
- **A session that never gets a case**: no state is written; no warning.
- **A run created later but owned by another session**: owner refusal warning;
  no steal.

## Migration Plan

- No data migration. Existing unlinked sessions can link on their next event if a
  run now exists.
- Successful/owned links keep their current behavior.

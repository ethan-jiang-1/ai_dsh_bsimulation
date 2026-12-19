# Design

## Context

- Checked rejected: R-006 (the breaker must observe without mutating tool results), R-014 (role boundaries remain plural); no new route.
- This change is the retry-observation family; shell, role and H2-option fixes are separate changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-820 | four repeated policy denials on a worker typed tool | role guard denial shadows the retry breaker before it can trip | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a fourth identical policy denial trips the retry circuit breaker before the role guard |

## Goals / Non-Goals

- Goal: the retry breaker guard is registered before other Host guards so its active trip is not shadowed; a poisoned agent getter still yields the existing `BIZSIM_EGRESS_FAIL_CLOSED` path.
- Non-Goal: changing retry thresholds or the shape of `ToolErrorCode` / breaker state.

## Decisions

1. **Guard order (`BUG-820`)**: in `apply(ctx)` the retry breaker effect (observer + guard) registers first, then host guards, then typed tools. The 4th same-code policy denial now returns `BIZSIM_RETRY_CIRCUIT_BREAKER`.
2. **Poison getter safety (`BUG-820`)**: `sessionIdFromSession` / `sessionIdFromAgent` catch only `Error` getters and return null, allowing the next Host guard to emit its fail-closed denial instead of the retry guard throwing. The named regression also probes this path.
3. **Test isolation**: existing role-boundary tests reset the breaker via a synthetic successful read in their shared helper so a burst of identical denials does not mask later role assertions; semantics of role assertions are unchanged.

## Alternatives

- Promote to openspec/rejected/: no (this restores the existing retry breaker requirement)
- Alternative not chosen: letting each guard call the unrelated breaker logic itself; it would duplicate state and violate one observer/one guard.

## Risks / Trade-offs

- Guard ordering changes the denial code observed after three same-code denials (now breaker first, as specified); existing role suite is isolated with synthetic successful reads so its focus remains role codes.

## Migration Plan

none

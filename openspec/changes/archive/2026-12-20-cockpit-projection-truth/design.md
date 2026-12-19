# Design

## Context

- Checked rejected: R-019 (no second state writer), R-024/R-025 (no ad-hoc parser/raw case I/O), R-045 (no global Cases scanning); no new rejected route.
- This change repairs the read-model truth path: host projection → route → client view model → dossier; the route-input boundary and takeover transaction are separated changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-832 | `syncStale: true` reaches a dossier re-derived from `p` | inner VM becomes `none/canAct=true`; no stale banner | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: FullLifecycleDossier keeps a stale projection non-actionable |
| BUG-833 | G12 FEEDBACK.md table, FEEDBACK.md directory, real `history/iter-0` | gate error recorded as unreadable blocker; directory errors `0/0`; rerunCount 0 | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection separates gate errors from read errors and counts real rerun history |
| BUG-834 | missing run_schema_version, FINAL.md directory, status superseded | legacy false; verified true; stage published | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection reports legacy readiness, invalid FINAL, and superseded publish truthfully |
| BUG-835 | `/bizsim/projection?session=…` with an active tracker entry | session stripped, breaker field undefined | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection route exposes the retry breaker found through the session query |

## Goals / Non-Goals

- Goal: make projection and its client derivation preserve gate/read classification, legacy visibility, publish validity, rerun history, stale eligibility and breaker state.
- Non-Goal: new projection schema fields, route path validation refusals, or session takeover transaction.

## Decisions

1. **Final classification (`BUG-833`)**: compute `readFailures` first, then filter `unreadable` blockers to `readFailures`; gate-only G12 remains in `errors` only. `collectFeedbackNotes` attempts the read whenever the path exists so a directory enters `readErrors`; `collectLineageState` counts `history/iter-*` and legacy `reruns/iter-*` through a de-duplicated iteration set.
2. **Legacy/publish truth (`BUG-834`)**: `readiness()` uses `stateSchemaVersion(state) < BRIEF_SCHEMA_VERSION` (missing schema = 0 → legacy); `publish.verified` requires no FINAL read error; `published` excludes `superseded`.
3. **Stale propagation (`BUG-832`)**: `deriveCaseViewModel` takes optional `syncStale`; `FullLifecycleDossier` forwards it into its internal derivation; `DecisionView` / `renderCaseStatusOrNotReady` / `briefNotReady` / `DecisionStudio` carry the outer VM's flag through the existing prop chain.
4. **Breaker query (`BUG-835`)**: `applyResolvedRunToUrl` sets `run` without deleting `session`, so the projection handler can use the session id for `readRetryBreakerSnapshot` and include the optional breaker field.

## Alternatives

- Promote to openspec/rejected/: no (restores existing cockpit projection/UI requirements; no new route)
- Alternative not chosen: change `retry-breaker` to key by run rather than session; that would change a broader state model and duplicate breaker snapshots.

## Risks / Trade-offs

- Adding optional `syncStale` props is backward-compatible; old preview props simply default false.
- Filtering blockers to final read failures could hide a malformed artifact error from a blocker array, but it remains in `errors[]` and gate diagnostics; read failures still block as before.

## Migration Plan

none

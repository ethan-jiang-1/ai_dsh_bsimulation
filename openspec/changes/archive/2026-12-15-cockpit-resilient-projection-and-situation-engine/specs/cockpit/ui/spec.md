# Delta Specification: cockpit/ui

## ADDED Requirements

### Requirement: Client tracks sync freshness, watches case state files, and derives uniform three-axis situations

The client store SHALL retain prior projection data with `syncStale: true` and `lastSuccessAt` on transient fetch failures while freezing action eligibility, clear cached projections on explicit `no-run`, expand `projectionFingerprint` and `watchWorkspaceFiles` across case state directories, observe optional `connection` and `userQuestions` via `ctx.get(...)`, and compute `(stage, owner, fault)` uniformly via pure `deriveCaseSituation()`.

#### Scenario: Sync freshness freezes stale actions, clears no-run caches, and synchronizes all slots via deriveCaseSituation

- **WHEN** a projection fetch transiently fails (`syncStale: true`), returns explicit `no-run`, DSH disconnects (`disconnected`), `userQuestions` updates, or middle-state files (`state.json`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `research/plan.json`, `candidates/*`) change
- **THEN** `store.ts` preserves prior data under `syncStale` with frozen actions until recovery, evicts cache on `no-run`, refreshes via expanded watches and fingerprints, and `deriveCaseSituation()` drives uniform cues across Header Chip, Input Dock, CaseCard, Brief, and DecisionView

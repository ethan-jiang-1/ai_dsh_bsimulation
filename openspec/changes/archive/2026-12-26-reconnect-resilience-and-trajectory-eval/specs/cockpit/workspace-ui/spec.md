## MODIFIED Requirements

### Requirement: Client tracks sync freshness, watches case state files, and derives uniform three-axis situations

The store SHALL keep prior projections under `syncStale: true` with `lastSuccessAt` during transient failures (freezing actions), evict on `no-run`, expand state watches/fingerprints, observe `connection`/`userQuestions` via `ctx.get(...)`, and derive `(stage, owner, fault)` via `deriveCaseSituation()`. Auto-binding SHALL track `idle | binding | bound | failed`, rebind on `false -> true`, and surface recovery only after repeated failures.

#### Scenario: Sync freshness freezes stale actions, clears no-run caches, and synchronizes all slots via deriveCaseSituation

- **WHEN** a projection fetch transiently fails (`syncStale: true`), returns explicit `no-run`, DSH disconnects (`disconnected`), `userQuestions` updates, or middle-state files (`state.json`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `research/plan.json`, `candidates/*`) change
- **THEN** `store.ts` preserves prior data under `syncStale` with frozen actions until recovery, evicts cache on `no-run`, refreshes via expanded watches and fingerprints, and `deriveCaseSituation()` drives uniform cues across Header Chip, Input Dock, CaseCard, Brief, and DecisionView

#### Scenario: Auto-binding distinguishes blank intake from failed reconnect and recovers on reconnect

- **WHEN** a blank session has no matched case versus a matched session hitting 3 consecutive bind failures followed by `connection` flipping `false -> true`, or rendering a `blocked` / `legacy` projection
- **THEN** blank intake remains `idle` with zero error banner, repeated failures enter `failed` with bilingual re-link and `Cases` controls, reconnect automatically resets retries and rebinds, and `blocked` or `legacy` projections hide `<AskOptions>`

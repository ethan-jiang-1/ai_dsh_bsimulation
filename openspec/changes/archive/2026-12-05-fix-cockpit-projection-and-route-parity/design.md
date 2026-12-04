# Design: fix-cockpit-projection-and-route-parity

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-533 | `candidate_selection = build_alternatives` in `reviewed` | `pendingHitl` returns `null`, hiding `candidate_selection` while `decisionRejection` still accepts `select` | `tests/lib/cockpit/consistency-oracle.spec.mjs :: pendingHitl offers candidate_selection after build_alternatives and oracle flags hidden ask` |
| BUG-534 | Live session owning case via `state.session_id` without workingDirectory binding | `POST /bizsim/cases` returns `currentRun: null` instead of resolving `owner` | `tests/lib/cockpit/cockpit-cases.e2e.mjs :: cases route returns currentRun for live session owning case without workingDirectory binding` |
| BUG-535 | Prior `publish | FAIL` followed by legal `advance:closed PASS` (`closed_unpublished`) | `buildProcessDetail` leaves `closed` at `stage: 'blocked'` with `exception: { key: 'gate' }` | `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail marks closed_unpublished done after prior publish fail and advance closed pass` |
| BUG-536 | `decision_review` in `candidates` phase with `pev/a` pass and `pev/c` fail | `buildProcessDetail` binds `validation` exception to completed `reviewed` instead of active `candidates` | `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail binds pev c fail exception to active candidates phase and leaves done reviewed clean` |
| BUG-537 | Non-object JSON (`[1,2,3]`, scalar) in `panel/verdicts/*.json` | `buildProcessDetail` counts 1 seat without error while `buildProjection` & `studio.mjs` mark panel unreadable | `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail rejects non-object JSON verdict arrays and scalars instead of counting seats` |

## Context

- Touched plane: deterministic software plane (`packages/bizsim-pack/src/cockpit/{projection,routes,process}.mjs` and `probes/e2e/consistency.mjs`).
- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`). None prohibit read-only projection/route fixes; fixes reinforce read-only projection parity (`R-037`).

## Goals / Non-Goals

- Restore strict parity between cockpit projections (`buildProjection`, `buildProcessDetail`), routes (`POST /bizsim/cases`), consistency oracle (`probes/e2e/consistency.mjs`), and state writer / sibling projections (`studio.mjs`).
- Non-goal: altering client-side `Cases` fallback behavior or loosening `single`-run exclusion in `POST /bizsim/cases`.

## Decisions

1. **BUG-533 (`projection.mjs` + `probes/e2e/consistency.mjs`)**: Treat `candidate_selection` with `latest.option === 'build_alternatives'` identically to `'revise'` in `due()`, keeping `candidate_selection` due until a candidate is selected (`select`) or rejected. Extend `oracleProblems()` to flag `reviewed` runs where `candidate_selection` is `revise` or `build_alternatives` without a pending `candidate_selection` HITL.
2. **BUG-534 (`routes.mjs`)**: Accept `resolved?.source === 'binding' || resolved?.source === 'owner'` in the live-agent branch of `casesRoute()`, matching the dormant-session branch while keeping `source === 'single'` excluded.
3. **BUG-535 (`process.mjs`)**: Clear `'publish'` from `unresolved` inside `markCoveredGates()` when `advance:closed` passes (`target === 'closed'`), preventing stale pre-close publish attempts from flagging `closed_unpublished` runs as blocked.
4. **BUG-536 (`process.mjs`)**: Surface `lane: picked.lane ?? null` from `readPev()` and update `exceptionOf()` so blocked/retry-exhausted checks run first on active blocked phases, and `pev.verdict === 'fail'` binds exclusively to `'candidates'` when `pev.lane === 'c'` or `'reviewed'` otherwise.
5. **BUG-537 (`process.mjs`)**: Replace bare `JSON.parse(text)` in `readVerdicts()` with `parseJsonObject(text, \`panel/verdicts/${name}\`)` from `../lib/read.mjs`, rejecting arrays/primitives/null consistently with `projection.mjs` (`panelStats`) and `studio.mjs`.

## Alternatives

- Rewriting `stageOf()` ordering alone for `BUG-535` instead of clearing `'publish'` in `markCoveredGates()`: rejected because leaving stale `'publish'` unresolved would still attach `exception: { key: 'gate' }` or diverge across state checks.
- Inferring PEV lane from `state.phase` in `exceptionOf()` for `BUG-536` instead of carrying `pev.lane`: rejected because `selectLatestPevLane()` already knows which lane (`'a'` vs `'c'`) produced the failing verdict.
- Promote to openspec/rejected/: no (local bug cluster restoring parity with existing `cockpit/projection` spec contracts)

## Risks / Trade-offs

- Low: all five fixes are strictly scoped to read-only projection/routing helpers and covered by deterministic regression tests.

## Migration Plan

- none

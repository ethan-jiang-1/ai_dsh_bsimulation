# Design: navigation-decision-authority

## Context

`state.mjs` imports `deriveCompass` from `navigation.mjs`, and `ledger.mjs` imports `mutateState`/`readState`/`withLock` from `state.mjs`. Meanwhile, `DECISION_OPTIONS`, `DECISION_PHASES`, `dispositionPhaseRejection`, and `decisionRejection` in `ledger.mjs` depend only on `latestDecision` from `decisions.mjs`.

## Goals / Non-Goals

- **Goals:**
  - Make `navigation.mjs` consult the single-owner `decisionRejection` predicate without introducing a `state.mjs <-> ledger.mjs` circular import.
  - Eliminate both contradictory advice paths in `navigation.mjs` (`blocked` suggesting `block`; `reviewed` + `candidates` suggesting H2/`deliver`/`closed`).
- **Non-Goals:**
  - Changing `ledger.mjs`'s exported surface (`tests/contracts/module-surface.spec.mjs` remains exact).
  - Adding `review_route=stop` handling to `decisionRejection` (scoped to Cluster C2b `BUG-369`).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-357` | `nextAction`/`phaseSkill`/`deriveCompass` on a `blocked` run or a `decision_review` `reviewed` run with `reviewRoute='candidates'` and legacy `candidateDisposition` | Advises `block_disposition block` or H2/`deliver` when the writer refuses both | `tests/lib/run/navigation.spec.mjs :: a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed` |

1. **Acyclic single owner (`decisions.mjs` + `ledger.mjs` re-export):**
   - Move `DECISION_OPTIONS`, `DECISION_PHASES`, `dispositionPhaseRejection`, and `decisionRejection` into `packages/bizsim-pack/src/lib/decisions.mjs` and re-export them from `packages/bizsim-pack/src/lib/ledger.mjs`.
   - Accept an optional 5th parameter `{ route = undefined }` in `decisionRejection(runDir, state, type, option, { route } = {})` so pure callers (`nextAction`/`phaseSkill`) pass `{ route: facts.reviewRoute ?? null }` without touching the filesystem while `runDir`-backed callers (`ledger.mjs`, `projection.mjs`) behave identically.
2. **Compass reader (`navigation.mjs`):**
   - Add `acceptedDecisionOptions(state, type, facts)` filtering `DECISION_OPTIONS[type]` through `decisionRejection(null, state, type, opt, { route: facts.reviewRoute ?? null }) === null`.
   - On `state.status === 'blocked'`: format `Record block_disposition ${acceptedDecisionOptions(state, 'block_disposition', facts).join('|')}.` → `Record block_disposition resume|supersede.` (falling back to `'Terminal; no further action.'` if `options.length === 0`, e.g. `closed` + `blocked`).
   - On `state.phase === 'reviewed'`: allow the H2 / `'deliver'` / `target: 'closed'` branch on `facts.candidateDisposition` ONLY when `acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0`.

## Alternatives

- **Importing `decisionRejection` from `ledger.mjs` into `navigation.mjs`:** Rejected because `state.mjs -> navigation.mjs -> ledger.mjs -> state.mjs` creates a circular ES module cycle that risks TDZ failures on top-level imports.

## Risks / Trade-offs

- `tests/lib/run/navigation.e2e.mjs:35` previously asserted `phaseSkill(reviewed, { reviewRoute: 'candidates', candidateDisposition: 'adopt' }) === 'deliver'` for `decision_review`, which codified the pre-`BUG-353` behavior. Updating that assertion to `'candidate'` aligns the test with the writer contract (while `validated` still returns `'deliver'`).

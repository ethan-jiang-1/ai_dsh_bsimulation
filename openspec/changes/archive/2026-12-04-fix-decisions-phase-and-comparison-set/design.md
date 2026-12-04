# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-504` | `candidate_disposition` at `reviewed` with no `review_route`, or `candidate_selection --candidate C1` when set is `['C1','C2']` | Bypassed `candidates -> validated` and shrank `comparisonSet` to `['C1']` | `tests/lib/run/comparison-set.e2e.mjs :: a single selection cannot replace a confirmed set` & `decision_review at reviewed rejects H2 candidate_disposition before review_route and non-candidate flags` |
| `BUG-496` | `frame_run` or `review_route` passed `--candidate C99` | Exited 0 and mutated `state.active_candidate` | `tests/lib/run/comparison-set.e2e.mjs :: decision_review at reviewed rejects H2 candidate_disposition before review_route and non-candidate flags` |

## Context

`packages/bizsim-pack/src/lib/decisions.mjs` and `ledger.mjs` implement the deterministic state-writer protocol shared between CLI commands and cockpit readiness/HITL projection (`navigation.mjs`).

## Goals / Non-Goals

- Refuse `candidate_disposition` at `reviewed` on `decision_review` unless `review_route === 'finalize'`.
- Refuse single `--candidate` overwrites when `comparisonSet` has >1 members.
- Refuse `--candidate` / `--candidates` on non-candidate decisions (`frame_run`, `basis_authorize`, `review_route`, `research_approve`, `block_disposition`) and non-`select` `candidate_selection` options.
- Non-goals: altering single-candidate (`['C1']`) `comparisonSet` semantics or requiring `review_route` before `candidate_disposition` on `quick_review`.

## Decisions

1. Narrow `dispositionPhaseRejection` specifically on `state.run_type === 'decision_review' && state.phase === 'reviewed' && route !== 'finalize'`, preserving distinct diagnostics for `'candidates'` vs `null`/`other`.
2. Guard `allowsCandidateFlag = type === 'candidate_disposition' || (type === 'candidate_selection' && option === 'select')` at the validation prologue of `appendDecision` before lock acquisition.
3. Guard `members && members.length > 1` on single-candidate `select` while keeping existing membership verification.

## Alternatives

- Blocking `candidate_disposition` at `reviewed` unconditionally for all run types: rejected because `quick_review` tests record `candidate_disposition` directly at `reviewed` without a `review_route` row.

## Risks / Trade-offs

- Tests that previously omitted `review_route=candidates` + `validated` before calling `candidate_disposition` on `decision_review` (`iteration-binding.e2e.mjs`) were updated to follow the `candidates -> validated` sequence.

## Migration Plan

none

## Open Questions

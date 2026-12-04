# Proposal: fix-decisions-phase-and-comparison-set

<!-- If this change records a durable decision, add one row to docs/reference/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

Two decision-ledger protocol boundaries allowed inconsistent phase/candidate state mutations:
1. `dispositionPhaseRejection` (`packages/bizsim-pack/src/lib/decisions.mjs`) only rejected `candidate_disposition` at `reviewed` when `review_route === 'candidates'`, allowing `decision_review` runs with no recorded `review_route` to record H2 prematurely at `reviewed`; simultaneously `appendDecision` (`packages/bizsim-pack/src/lib/ledger.mjs`) only rejected `--candidate` IDs absent from `comparisonSet`, allowing `--candidate C1` to overwrite and shrink a multi-member `['C1', 'C2']` set (`BUG-504`).
2. `appendDecision` accepted `--candidate` / `--candidates` on non-candidate decisions (`frame_run`, `basis_authorize`, `review_route`, `research_approve`, `block_disposition`) and non-select `candidate_selection` options, mutating `state.active_candidate` (`BUG-496`).

## 可观察断言

- 入口: `bsim decide <runDir> --type ...` / `appendDecision` / `decisionRejection`
- 看到: `decision_review` at `reviewed` rejects `candidate_disposition` unless `review_route === 'finalize'`; `--candidate` cannot shrink a multi-member `comparisonSet`; non-candidate decisions reject `--candidate`/`--candidates` without mutating `state.active_candidate`.
- 反例: reverting `dispositionPhaseRejection`, multi-member shrinkage check, or the `--candidate/--candidates` type guard causes `tests/lib/run/comparison-set.e2e.mjs` to fail RED.

## What Changes

- Require `review_route === 'finalize'` before accepting `candidate_disposition` on `decision_review` at `reviewed` (`decisions.mjs`).
- Forbid `--candidate` selection from overwriting a multi-member `comparisonSet` (`ledger.mjs`).
- Reject `--candidate` / `--candidates` whenever decision is not `candidate_selection --option select` or `candidate_disposition` (`ledger.mjs`).
- Align `tests/lib/gates/iteration-binding.e2e.mjs` candidate-disposition test with explicit `review_route=candidates -> validated` progression.
- 明确不做：不改变 `quick_review` / `stress_test` 无候选路径或单候选 `['C1']` 合法 `finalize` 流程。

## Capabilities

### New Capabilities

- none: existing `run/protocol` capability owns H1/H2 decision routing and candidate comparison sets.

### Modified Capabilities

- none: skip-specs bug-fix hardening `decisionRejection` and `appendDecision` enforcement (`x-conforms-to: run/protocol::H2 disposition is recorded at the review route`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`
- Compatibility: preserves single-member `comparisonSet`, `review_route=finalize` without candidates, and `quick_review`/`stress_test` dispositions.
- Acceptance: `tests/lib/run/comparison-set.e2e.mjs`, `tests/lib/gates/iteration-binding.e2e.mjs`, run/cockpit/defensive suites, `pnpm typecheck`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x2.

## Decomposition

- source_issue: `BUG-504-decisions-prevalidation-h2-bypass-and-comparison-set-shrinkage`
- change_count: 1
- this_change: `fix-decisions-phase-and-comparison-set`
- carried_issues: `BUG-496-decisions-non-candidate-accepts-candidate-flag-mutating-state`
- why_this_many: single `run/protocol` H1/H2 decision validation & candidate-flag binding family shared between `decisions.mjs` and `ledger.mjs`.
- not_split_because: both bugs govern `appendDecision`/`decisionRejection` option, phase, and `--candidate` flag validation in one writer protocol.
- landing_order: 1. `decisions.mjs` pre-validation H2 guard; 2. `ledger.mjs` candidate flag & shrinkage guards; 3. regression tests in `comparison-set.e2e.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/decisions.mjs`
- seam: protocol
- bounded question: Does `bsim decide` block premature `decision_review` H2 dispositions at `reviewed`, comparison-set shrinkage, and unauthorized `--candidate` mutations?
- adjacent contracts: `run/protocol::The review route is a human decision`, `run/protocol::Candidate decisions are finite and name a real candidate`
- evidence seam: `decisionRejection` / `appendDecision` / `bsim decide`
- not in scope: `comparisonSet` retry digest invalidation (`retryExhausted`) or PEV gates.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/decisions.mjs`
- discovery entry: `tests/lib/run/comparison-set.e2e.mjs`
- earliest capture layer: `.e2e.mjs` (`bsim decide` + `decisionRejection`)

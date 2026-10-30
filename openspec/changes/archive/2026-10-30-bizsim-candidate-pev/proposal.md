# Proposal: bizsim-candidate-pev

## Why

`run-protocol` and the PEV gate currently bind `state.active_candidate` to one PLAN and treat other candidate lanes as superseded. This cannot enforce the approved contract: H1 confirms a complete comparison set, every item is compared under common criteria/scenarios and gets its own PEV-C history, and H2 is available only after every current PLAN revision passes. The approved failure policy also requires a new H1 confirmation of unchanged set membership after each owner revision, full-set re-comparison/revalidation, a maximum of two retries per candidate, and a persistent blocked outcome when exhausted.

## What Changes

- Persist the complete H1-confirmed comparison set and bind each member's PLAN revision/digest plus append-only PEV-C attempts to that set.
- Require H1 to reconfirm the exact unchanged comparison-set membership after a failed PLAN is revised; then re-run common-criteria comparison and PEV-C for every current PLAN revision.
- Permit at most two retries per candidate. After the next failure, keep the candidate route persistently blocked, preserve the failure history, and refuse candidate H2/FINAL; hand off to human review or a new case.
- Aggregate the PEV gate across all confirmed set members and require every current PLAN revision to pass before H2; enforce the critical-guard gate before adoption/progression.
- 明确不做：do not change the candidate cap, silently remove/replace a set member, create a new case automatically, add a second state writer, or modify the existing cockpit renderer.

## Capabilities

### New Capabilities

- none: `run-protocol` owns decision routes, candidate state, and phase transitions; `run-gates` owns validation and advance enforcement.

### Modified Capabilities

- `run-protocol`: retain a confirmed comparison set, PLAN revision identity, per-candidate PEV history/retry state, H1 re-confirmation, and terminal candidate-route block.
- `run-gates`: validate all candidate current revisions and make failure/retry-exhaustion or an unsatisfied critical guard block H2 and progression.

## Impact

- Owner files: state schema/validation and decision ledger; candidate/PEV CLI and skills; PLAN/PEV digest and iteration readers; PEV/plan/structure/final gates and phase transitions; Brief/Process projections only if needed to keep existing claims correct; tests and `docs/spec-trace.md`.
- Compatibility: one active candidate remains valid only for legacy schemas under their existing gate set. New protocol rows/state fields require explicit schema/version compatibility; no archived case is silently migrated or reinterpreted as a confirmed multi-candidate set.
- Acceptance: keyless tests prove complete-set persistence, no comparison before H1 confirmation, per-candidate PLAN/PEV history, PEV failure blocking, exact-set H1 reconfirmation after revision, full-set revalidation, two-retry exhaustion staying blocked with no candidate H2/FINAL, and guard failure blocking adoption/progression.

## Decomposition

- source_issue: `2026-10-29-bizsim-product-journey`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: This is the second protected `run-protocol` landing, dependent on the checkpoint/complete-set answer rows in `bizsim-question-checkpoints`; it adds the candidate-specific state and aggregate `run-gates` behavior under the four-requirement ceiling.
- not_split_because: PLAN revision identity, attempt history, retry cap, aggregate PEV, and blocked H2 behavior are one candidate-validation lifecycle. The preceding question/card-row contract is a prerequisite change, not an independent alternative implementation.
- landing_order: `bizsim-question-checkpoints` -> `case-entry-integrity` shared entry proof -> `bizsim-candidate-pev`

## Change Focus

- primary owner: `run-protocol` candidate lifecycle, with adjacent `run-gates` enforcement
- seam: state
- bounded question: can a case prove that every unchanged H1-confirmed candidate's current PLAN revision passed PEV-C before H2, while keeping failures and exhausted retries blocked and auditable?
- adjacent contracts: `candidate-plan` owns PLAN content/structure; `decision-brief` owns FINAL meaning; `case-entry-integrity` owns the single create route; cockpit remains a read-only consumer.
- evidence seam: adversarial keyless gate matrix with two/three candidates, stale and missing revisions, membership-change attempts, failing lanes, retry counts 0/1/2/3, H1 re-confirmation and H2/FINAL/publish attempts.
- not in scope: forecast/Monte Carlo, automated candidate removal/replacement, automatic case creation, new cockpit visualization, or changing PLAN content requirements unless the new digest binding requires a versioned contract.
- triggered policies: `openspec/policies/human-decision-boundaries.md`; `openspec/policies/evidence-and-claims.md`; `openspec/policies/simple-reliable-control.md`.

## Approval

- approver: human: repository owner (session instruction, 2026-10-29)
- date: 2026-10-29
- decision: approved
- conditions: D81 set approval; D85 approves the candidate-PEV landing after D84; preserve complete comparison membership through retries; fail closed on missing history, exhaustion, stale PLAN digest, or an unsatisfied guard.
- decision_id: D85

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + `openspec/specs/run-gates/spec.md`
- discovery entry: the H1-confirmed comparison set and its per-candidate validation records; the root Lead remains the user-facing H1/H2 owner
- earliest capture layer: record PLAN revision/digest and PEV attempt history before a candidate may contribute to validated/H2

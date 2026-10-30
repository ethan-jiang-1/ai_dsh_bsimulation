# Proposal: bizsim-question-checkpoints

## Why

A new-case form collects a decision question, but `createCase()` does not pass it to `initRun()`, so the case starts with `TBD in H0.` and the initiating question is lost. The current run contract treats a non-empty RUN question as if it were confirmed, has no auditable H0 candidate-drafting authorization, and exposes contradictory H1/H2 card guidance. Basis digest authorization is gated by a row but the user-facing independent approval Ask is not consistently specified. These gaps affect persisted state, human decisions, and advancement, so they are a protected `run-protocol` change sourced by `2026-10-29-bizsim-product-journey`.

## What Changes

- Initialize the sole `RUN.md## Decision question` from the submitted question; derive pending until an explicit `frame_run confirm`, including legacy runs without such a row and after `revise`; deny phase advancement while pending.
- Carry optional candidate-drafting permission in the same H0 answer and persist an auditable fact; absent, pending, timeout, and operator answers do not grant human authorization.
- Present Basis digest authorization as an independent native Ask after showing the current digest/material summary; pending or timeout creates no authorization row.
- Preserve the approved one-Ask-per-checkpoint rule; record no-candidate H1 route and its later four-way H2 disposition as separate answers/rows. Candidate-route H1 composite route+full-set mapping is defined by the dependent `bizsim-candidate-pev` change.
- 明确不做：不 add a second question file/state authority, no parallel case-create route, no new cockpit answer path, no per-candidate PEV aggregation/retry implementation in this change, and no general input preflight implementation beyond preserving the accepted question payload.

## Capabilities

### New Capabilities

- none: `run-protocol` already owns question, H0, Basis authorization, decisions, and checkpoint semantics.

### Modified Capabilities

- `run-protocol`: persist the proposed question in the existing RUN field; require explicit H0 confirmation plus auditable optional candidate authorization; define the independent Basis Ask and allow four no-candidate H2 dispositions.
- `legacy-runs`: apply the explicit-H0-confirm requirement to legacy runs without rewriting their stored schema or creating a second question field.

## Impact

- Owner files: run initialization/question persistence, decision ledger and CLI validation, H0 and Basis ask-producing skill content, no-candidate H2 delivery/card content, navigation/projection reads, legacy compatibility tests, and `docs/spec-trace.md`.
- Compatibility: new cases seed their existing RUN question field from the entry payload; existing and legacy cases without `frame_run confirm` become pending and cannot advance until a human confirms. Legacy files/schema remain unchanged; no second state file is introduced.
- Acceptance: tests prove question retention, H0 revise/confirm lifecycle, legacy pending behavior, auditable authorization and failure when absent/operator/timeout, digest-bound independent Basis Ask with no row on timeout, and a separate no-candidate H2 card with all four dispositions.

## Decomposition

- source_issue: `2026-10-29-bizsim-product-journey`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: This first protected `run-protocol` landing establishes the human question and checkpoint record contract; candidate PEV aggregation is a dependent second landing so each stays within the four-requirement review limit.
- not_split_because: H0, Basis, and H1/H2 checkpoint mapping share the same ledger/answer contract and can land together; they do not own case creation or multi-candidate validation storage.
- landing_order: `bizsim-question-checkpoints` -> `case-entry-integrity` handoff verification -> `bizsim-candidate-pev`

## Change Focus

- primary owner: `run-protocol`
- seam: state
- bounded question: can the existing question and each approved human checkpoint answer produce exactly the required auditable row(s), while every unconfirmed question remains blocked?
- adjacent contracts: `cockpit` reads the projection; `deployment`/`case-entry-integrity` submits the existing create request; `run-gates` enforces transitions; `simulation-basis` owns the Basis digest content.
- evidence seam: keyless tests for RUN question + frame rows, authorization provenance, digest-bound Basis rows, card/ledger mapping, and negative advancement cases; live evidence only after apply.
- not in scope: candidate-set PLAN/PEV histories and retry transitions (change 2/2), create route/race/session mechanics (entry issue), cockpit redesign, or changing external DSH-owned surfaces.
- triggered policies: `openspec/policies/human-decision-boundaries.md`; `openspec/policies/evidence-and-claims.md`; `CHARTER.md` one-state-writer invariant.

## Approval

- approver: human: repository owner (session instruction, 2026-10-29)
- date: 2026-10-29
- decision: approved
- conditions: D81 set approval; D84 authorizes this question/checkpoint landing; D83 owns the entry integrity route; D85 is a separate dependent candidate-PEV landing; keep the exact `RUN.md## Decision question` as the sole question field and treat all cases without H0 confirm as pending.
- decision_id: D84

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `RUN.md## Decision question` -> H0 -> Basis -> H1/H2 native Ask cards
- earliest capture layer: entry payload persistence and H0 question/authorization record before any phase advancement

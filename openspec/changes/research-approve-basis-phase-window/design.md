# Design

## Context

`bsim research record` already accepts `state.phase` in `['intake', 'framed', 'basis']`, and `validatePlan` requires `gap_basis_refs` to cite `B-*` IDs created in `basis`. Only `DECISION_PHASES.research_approve` in `packages/bizsim-pack/src/lib/ledger.mjs` (and older prose in `run-state.md` / skills) restricted `research_approve` to `['intake', 'framed']`.

## Goals / Non-Goals

- **Goals**:
  - Allow `research_approve` in `basis` (before `basis_authorize` advances to `simulated`).
  - Keep `simulated`, `reviewed`, `candidates`, `validated`, and `closed` strictly forbidden for `research_approve`.
  - Align `run-state.md`, `basis/SKILL.md`, `intake/SKILL.md`, and `OPERATIONS.md` cleanly within resident prompt budgets.
- **Non-Goals**:
  - Allowing unapproved `web_fetch` or loosening `research record`/`accept` guards.

## Decisions

1. **Extend `DECISION_PHASES.research_approve` to `['intake', 'framed', 'basis']`**: Single-source update in `ledger.mjs`, matching `research record`'s existing pre-simulation check (`['intake', 'framed', 'basis']`) and `webEgressDecision`'s pre-`reviewed` egress rule.

## Alternatives

- Allowing backwards `advance` from `basis` to `framed`: rejected because unidirectional phase advancement is a core state-machine invariant (`run-protocol`).

## Risks / Trade-offs

- If public research sources are recorded during `basis`, the Lead must ensure `basis/BASIS.md` and `basis/basis.json` reflect updated rows before computing the final `basisDigest` for `basis_authorize`. Document this explicitly in `basis/SKILL.md`.

## Migration Plan

- No data migration needed; existing ledgers remain valid.

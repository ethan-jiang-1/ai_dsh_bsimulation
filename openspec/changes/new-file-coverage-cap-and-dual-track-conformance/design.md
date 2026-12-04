# Design

## Context

- Checked rejected: `R-018`, `R-047`, `R-048`, `R-049`, `R-051`, `R-052`, `R-053`
- Touched plane: deterministic software plane (quality gate `baseline-guard`, consistency probe oracle, mutant runner, and contract/check test suites; zero shipped product runtime changes).
- Issue card: `_backlog/issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md`.

## Goals / Non-Goals

- **Goals**:
  1. Cap newly introduced files in `checks/quality/coverage-baseline.json` (`host <= 8`, `client <= 12`) in `checks/quality/baseline-guard.mjs` unless explicitly waived via `BSIM_ALLOW_BASELINE_RELAX`.
  2. Prove shipped `packages/bizsim-pack/scaffold/templates/run/**` templates and `presets/{lead,validator}/skills/*/SKILL.md` operational contracts pass real `runGate(...)` rules without synthetic hand-written fixtures.
  3. Replace hardcoded 3-phase `if (phase === ...)` completeness branches in `probes/e2e/consistency.mjs::oracleProblems` with writer-derived completeness over `DECISION_PHASES`, `DECISION_OPTIONS`, and `decisionRejection`.
  4. Add 5 targeted mutants (`M55..M59`) covering 0-mutant hotspot files (`projection.mjs`, `intake-actions.mjs`, `decision-studio.mjs`, `tool-views.mjs`, `ingest-pdf.mjs`) and refresh `checks/mutants/baseline.json` at 59/59 killed.
- **Non-Goals**:
  - Do not alter runtime behavior in `packages/bizsim-pack/src/**`.
  - Do not retroactively tighten historical entries already committed in `checks/quality/coverage-baseline.json`.
  - Do not hand-maintain shadow gate/command allowlists (`R-018`) or target internal helper suites in mutants (`R-052`).

## Decisions

1. **New-file coverage cap (`checks/quality/baseline-guard.mjs`)**:
   - Export `NEW_FILE_MAX_UNCOVERED = { host: 8, client: 12 }`.
   - In `checkCoverageRelaxation`, when `!baseFiles[file]` and `Number.isInteger(currEntry?.maxUncovered)` and `currEntry.maxUncovered > NEW_FILE_MAX_UNCOVERED[scopeLabel]`, record a relaxation error citing `RELAX_HINT` so `BSIM_ALLOW_BASELINE_RELAX` governs exemptions uniformly (`R-053`).
2. **Executable template & skill conformance (`template-skill-gate-conformance.spec.mjs`)**:
   - Read shipped templates directly from `packages/bizsim-pack/scaffold/templates/run/**`, substitute placeholder tokens with minimal valid content, materialize a temp run via `initRun`, and execute real `runGate(runDir, ...)` across `assessment`, `plan`, `pev`, `panel`, `final`, `brief`, and `structure`, plus negative controls proving deleted required headings/columns fail the real gate.
   - Verify `presets/lead/skills/{synthesize,basis,candidate,deliver}/SKILL.md` and `presets/validator/skills/pev-validate/SKILL.md` required table columns, artifact paths, and phase sequencing against live gate contracts without duplicating command/gate lists (`R-018`).
3. **Writer-derived completeness in `probes/e2e/consistency.mjs`**:
   - Derive due mandatory HITL checkpoints in `oracleProblems` by iterating over `DECISION_PHASES` × `DECISION_OPTIONS` × `decisionRejection` (respecting `review_route=stop`, terminal/blocked/exhausted/closed states, optional `research_approve`, optional `candidate_selection@candidates` reconfirm, `revise`/`build_alternatives` re-due semantics, and `basis_digest` staleness).
   - Flag any active run whose writer-derived due checkpoint is hidden (`hitl === null`) or mismatched.
4. **Five hotspot mutants (`checks/mutants/run.mjs`)**:
   - Add `M55..M59` targeting `src/cockpit/projection.mjs`, `src/client/surfaces/intake-actions.mjs`, `src/client/surfaces/decision-studio.mjs`, `src/client/surfaces/tool-views.mjs`, and `src/lib/ingest-pdf.mjs`, each paired with a public `.spec.mjs` suite (`R-052`) verified via `pnpm test:mutants`.

## Alternatives

- **Retroactively capping existing files in `staticBaselineProblems`**: rejected — would force either massive unrelated coverage churn or immediate `BSIM_ALLOW_BASELINE_RELAX` bypasses; capping new files in `checkCoverageRelaxation` stops new debt immediately while existing files continue ratcheting down.
- **Static regex linting of templates without executing `runGate`**: rejected — static regex checks drift from real gate rules just like hand-written fixtures; running real `runGate(...)` on instantiated shipped templates eliminates the second source of truth.
- Promote to openspec/rejected/: no (existing R-018, R-052, and R-053 already cover these invariants)

## Risks / Trade-offs

- **Risk**: Writer-derived completeness in `oracleProblems` could false-positive on optional decisions (`research_approve`, `candidate_selection` at `candidates`).
  - **Mitigation**: Explicitly distinguish mandatory phase checkpoints from optional decisions and verify all existing fixtures (`tests/fixtures/consistency-known-bad/`) plus expanded known-bad cases in `tests/lib/cockpit/consistency-oracle.spec.mjs`.
- **Risk**: Template instantiation tests could become brittle if they assert exact wording instead of gate pass/fail.
  - **Mitigation**: Assert real `runGate(...)` `ok: true` on instantiated templates and `ok: false` when removing a required heading/column.

## Migration Plan

none

# Design: fix-skill-and-template-gate-schema

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-543 | Lead writes `assessment/DECISIONS.md` following `synthesize/SKILL.md` (`id`, `basis refs`, `evidence refs`, `plan effect`) | `bsim check --gate assessment` fails missing `d-id`, `basis_refs`, `evidence_refs`, `plan_effect` | `tests/contracts/presets.spec.mjs :: synthesize skill specifies exact assessment DECISIONS columns required by checkAssessment` |
| BUG-544 | Lead writes `basis/BASIS.md` + `basis.json` + `sources.json` following `basis/SKILL.md` | `bsim check --gate basis` / `sources` fails missing `frame_ref` column/field and `source_id` | `tests/contracts/presets.spec.mjs :: basis skill specifies frame_ref column in Basis Items and source_id in Sources matching checkBasis and checkSources` |
| BUG-545 | Validator fills `PEV-C/VALIDATE.template.md` following `pev-validate/SKILL.md` and `validator/preset.patch.yml` | `bsim check --gate pev` fails `source set does not name PLAN.md` | `tests/contracts/presets.spec.mjs :: PEV-C VALIDATE template pev-validate skill and validator preset include PLAN.md reference accepted by checkPev` |

## Context

- Touched plane: model-visible agent plane (`packages/bizsim-pack/presets/{lead,validator}` and `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`).
- Checked rejected: `openspec/rejected/agent.md` (`R-014`..`R-018`). Resident byte budgets (`R-015`, `lead <= 6200`, `totals <= 16500`, `skillCatalog <= 2200`) and English structural identifiers (`R-018`) apply cleanly.

## Goals / Non-Goals

- Bring model-visible skills, templates, and validator patch instructions into 1:1 schema agreement with existing v3+/v7+ deterministic gates while respecting resident patch byte ceilings.
- Non-goal: altering gate implementations or translating structural identifiers (`R-018`).

## Decisions

1. **BUG-543 (`synthesize/SKILL.md`)**: Specify exact column identifiers `d-id`, `claim / judgment`, `basis_refs`, `evidence_refs`, `confidence`, `impact`, `status`, `reviewer`, `plan_effect` directly matching `checkSettlement` in `assessment.mjs`.
2. **BUG-544 (`basis/SKILL.md`)**: Add `frame_ref` directly inside the `## Basis Items` fenced schema, document empty-string `""` `frame_ref` for non-constraint/decision_preference items in `basis.json`, and rename `id` to `source_id` in the `## Sources` rule matching `sources.mjs`.
3. **BUG-545 (`PEV-C/VALIDATE.template.md`, `pev-validate/SKILL.md`, `validator/preset.patch.yml`)**: Add `- source_set: candidates/<candidate-id>/PLAN.md, pev/c/iter-<n>/PLAN.md` to `PEV-C/VALIDATE.template.md`, require carrying `source_set` naming `PLAN.md` on PEV-C in `pev-validate/SKILL.md`, and add a compact reminder in `validator/preset.patch.yml` staying well within the `16500` byte total ceiling.

## Alternatives

- Relaxing `checkAssessment` / `checkBasis` / `checkPev` to accept legacy aliases instead of fixing skills: rejected because structural identifiers must stay strict and consistent across runs (`R-018`).
- Promote to openspec/rejected/: no (local carrier-alignment bug cluster enforcing existing `agent/orchestration` and `R-018` contracts)

## Risks / Trade-offs

- Negligible: existing resident byte budget tests in `presets.spec.mjs` verify all modified patches remain below byte limits.

## Migration Plan

- none

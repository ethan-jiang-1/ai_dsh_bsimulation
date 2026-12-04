# Proposal: fix-skill-and-template-gate-schema

## Why

Three skill/template schema drift bugs (`BUG-543`, `BUG-544`, `BUG-545`) caused model agents following shipped instructions and official templates verbatim to emit artifacts rejected by `bsim check`:
- `BUG-543`: `presets/lead/skills/synthesize/SKILL.md` specified bare `id` and space-separated `basis refs`, `evidence refs`, `plan effect`, whereas `checkAssessment` rejects tables lacking `d-id`, `basis_refs`, `evidence_refs`, and `plan_effect`.
- `BUG-544`: `presets/lead/skills/basis/SKILL.md` omitted `frame_ref` from the `## Basis Items` column pattern, did not explicitly require empty string `""` `frame_ref` on non-constraint rows in `basis.json`, and wrote `id` instead of `source_id` for `Sources`, failing `checkBasis` and `checkSources`.
- `BUG-545`: `scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, `presets/validator/skills/pev-validate/SKILL.md`, and `presets/validator/preset.patch.yml` omitted the `PLAN.md` reference required by `checkPev` on v7+ candidate lanes (`source set does not name PLAN.md`).

## 可观察断言

- 入口: Shipped skills (`synthesize/SKILL.md`, `basis/SKILL.md`, `pev-validate/SKILL.md`), `PEV-C/VALIDATE.template.md`, `validator/preset.patch.yml`, and `bsim check --gate assessment|basis|sources|pev`
- 看到: Model-visible skill schemas and filled `PEV-C/VALIDATE.template.md` match exact machine column names (`d-id`, `basis_refs`, `evidence_refs`, `plan_effect`, `frame_ref`, `source_id`) and `PLAN.md` references required to pass `checkAssessment`, `checkBasis`, `checkSources`, and `checkPev`.
- 反例: Reverting any of the skill or template fixes causes its corresponding permanent contract regression in `tests/contracts/presets.spec.mjs` to fail RED.

## What Changes

- Update `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` to name exact `d-id`, `claim / judgment`, `basis_refs`, `evidence_refs`, and `plan_effect` columns for `assessment/DECISIONS.md`.
- Update `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md` to include `frame_ref` in the `## Basis Items` column schema, require empty-string `frame_ref` in `basis.json` for non-constraint roles, and specify `source_id` in `## Sources`.
- Add `- source_set: candidates/<candidate-id>/PLAN.md, pev/c/iter-<n>/PLAN.md` to `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, document it in `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, and remind `PEV-C 须含 source_set（含 PLAN.md）` inside `packages/bizsim-pack/presets/validator/preset.patch.yml`.
- Add three permanent gate-backed regression tests in `tests/contracts/presets.spec.mjs` and update `checks/test/suite-census.json`.
- 明确不做：Does not relax gate rules (`assessment.mjs`, `basis.mjs`, `sources.mjs`, `pev.mjs`) or alter PEV-A templates.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`
  - `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`
  - `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
  - `packages/bizsim-pack/presets/validator/preset.patch.yml`
  - `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`
  - `tests/contracts/presets.spec.mjs`
  - `checks/test/suite-census.json`
- Compatibility: Model-visible skill/template alignment within resident patch byte ceilings (`totals.patchBytes <= 16500`).
- Acceptance: `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`, `tests/contracts/doc-contract.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x3.

## Decomposition

- source_issue: `BUG-543-synthesize-skill-wrong-assessment-decisions-columns`
- change_count: 1
- this_change: none
- carried_issues: `BUG-544-basis-skill-omits-required-frame-ref-and-source-id`, `BUG-545-pevc-validate-template-and-skill-omit-plan-md`
- why_this_many: All three cards address model-visible skill/template schema drift against `bsim check` gates (`agent/orchestration::Shipped carriers stay aligned with phase and gate contracts`).
- not_split_because: They belong to one bounded model-visible carrier alignment contract (`presets/*/skills` + `scaffold/templates`) verified together in `tests/contracts/presets.spec.mjs`.
- landing_order: Single cluster landing (`BUG-543`, `BUG-544`, `BUG-545`).

## Change Focus

- primary owner: `packages/bizsim-pack/presets/` + `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/`
- seam: skill
- bounded question: Do shipped Lead/Validator skills and PEV-C templates specify the exact columns, JSON fields, and `PLAN.md` references required by `checkAssessment`, `checkBasis`, `checkSources`, and `checkPev`?
- adjacent contracts: `openspec/specs/agent/orchestration/spec.md`, `packages/bizsim-pack/src/lib/gates/{assessment,basis,sources,pev}.mjs`
- evidence seam: `tests/contracts/presets.spec.mjs` (both text schema checks and real gate runs on generated fixtures) + `pnpm backlog:prove-red`
- not in scope: Changing deterministic gate validation logic in `src/lib/gates/`.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/` and `packages/bizsim-pack/scaffold/templates/`
- discovery entry: `_backlog/bugs/BUG-543..545`
- earliest capture layer: `tests/contracts/presets.spec.mjs`

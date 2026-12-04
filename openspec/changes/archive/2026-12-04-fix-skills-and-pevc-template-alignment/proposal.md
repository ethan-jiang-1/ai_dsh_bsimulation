# Proposal: fix-skills-and-pevc-template-alignment

## Why

Three skill and scaffold template drift defects caused Lead and Validator runs following shipped prompts to violate runtime gates:
1. `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` `## Route` ordered `bsim advance <run> --to candidates` before `bsim decide --type candidate_selection`, tripping `DECISION_PHASES.candidate_selection` (`reviewed` only) (`BUG-497`).
2. `presets/lead/skills/candidate/SKILL.md` named `Execution Readiness` instead of `## Execution Readiness Summary` (`gates/plan.mjs`), while `scaffold/templates/run/candidates/PEV-C/{PLAN,VALIDATE}.template.md` and `presets/validator/skills/pev-validate/SKILL.md` omitted the required `comparison_round` header field (`gates/pev.mjs`) (`BUG-512`).
3. `presets/lead/skills/deliver/SKILL.md` advised omitting `--candidate` on `decision_review` when `comparison_round >= 1` has no `state.active_candidate` (failing `resolveDispositionCandidate` in `ledger.mjs`), and retained a dangling `(see step 2b)` reference (`BUG-513`).

## 可观察断言

- 入口: Lead `candidate`, Lead `deliver`, Validator `pev-validate` skills, and `PEV-C` scaffold templates (`PLAN.template.md`, `VALIDATE.template.md`).
- 看到: `candidate/SKILL.md` orders `bsim decide --type candidate_selection` before `bsim advance --to candidates` and names `Execution Readiness Summary`; `PEV-C/{PLAN,VALIDATE}.template.md` and `pev-validate/SKILL.md` declare `comparison_round`; `deliver/SKILL.md` documents `--candidate <id>` for multi-member comparison sets without referencing `step 2b`.
- 反例: Reverting any of the three hunks fails its named regression test in `tests/contracts/presets.spec.mjs` (`pnpm backlog:prove-red`).

## What Changes

- Reorder `## Route` and fix `Execution Readiness Summary` in `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`.
- Add `- comparison_round: <n>` to `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md` and `VALIDATE.template.md`, and instruct copying `comparison_round` in `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`.
- Remove `(see step 2b)` and align H2 `candidate_disposition` `--candidate <id>` rules with `ledger.mjs` in `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`.
- Add permanent regressions in `tests/contracts/presets.spec.mjs`.
- 明确不做：不修改 `decisions.mjs`、`ledger.mjs`、`gates/plan.mjs` 或 `gates/pev.mjs` 的门禁规则本身。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`
- Compatibility: additive alignment with v7..v11 comparison gates and existing `CANDIDATE.template.md`.
- Acceptance: `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-497-candidate-skill-orders-advance-before-candidate-selection`
- change_count: 1
- this_change: none
- carried_issues: `BUG-512-pevc-templates-and-skills-omit-comparison-round-and-readiness-summary`, `BUG-513-deliver-skill-omits-candidate-flag-and-cites-missing-step-2b`
- why_this_many: All three bugs are shipped prompt/template drift against the candidate comparison & PEV-C gate contracts.
- not_split_because: Tightly related skill/template instructions sharing `tests/contracts/presets.spec.mjs` regression coverage.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/presets/*/skills/**/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/*.template.md`
- seam: skill
- bounded question: Do shipped Lead/Validator skills and PEV-C templates match `DECISION_PHASES`, `resolveDispositionCandidate`, `gates/plan.mjs`, and `gates/pev.mjs`?
- adjacent contracts: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/gates/{plan,pev}.mjs`
- evidence seam: `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`
- not in scope: gate rule changes in `src/lib/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/`
- discovery entry: Lead candidate/deliver skills, Validator pev-validate skill, and PEV-C templates
- earliest capture layer: `tests/contracts/presets.spec.mjs`

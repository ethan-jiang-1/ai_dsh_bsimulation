# Tasks: fix-skill-and-template-gate-schema

## 1. Align skills, template, and validator preset with machine gates

- [x] 1.1 Write RED regression tests in `tests/contracts/presets.spec.mjs` covering `BUG-543`, `BUG-544`, and `BUG-545`
- [x] 1.2 Update `synthesize/SKILL.md`, `basis/SKILL.md`, `PEV-C/VALIDATE.template.md`, `pev-validate/SKILL.md`, and `validator/preset.patch.yml`
- [x] 1.3 Run `pnpm test:census -- --update` and verify contract suites pass GREEN

## 2. Sighting & Falsification

- [x] 2.1 Real entry: Lead `synthesize`/`basis` skills, Validator `pev-validate` skill + `preset.patch.yml`, and `PEV-C/VALIDATE.template.md` verified through `checkAssessment`, `checkBasis`, `checkSources`, and `checkPev`
- [x] 2.2 Falsifier: Verified all 3 tests fail RED before fix (`R1=1`, `R2=1`, `R3=1`), and verified individually via `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: Lead and Validator skills and PEV-C template now emit exact table columns (`d-id`, `basis_refs`, `evidence_refs`, `plan_effect`, `frame_ref`, `source_id`) and `PLAN.md` `source_set` lines accepted by `bsim check`.
- 影响面: `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt / template schema drift causing deterministic gate failure
- 选层理由: `tests/contracts/presets.spec.mjs` checks both exact carrier text and runs real `checkAssessment`/`checkBasis`/`checkSources`/`checkPev` gates against generated fixtures in milliseconds; live LLM runs add non-determinism with zero schema signal beyond real gate calls.
- 台阶: 2
- 实际跑了什么:
  - `node --test tests/contracts/presets.spec.mjs tests/contracts/carrier-consistency.spec.mjs tests/contracts/doc-contract.spec.mjs` -> 62/62 passed (0 fail)
  - `pnpm verify:fast`
  - `pnpm backlog:prove-red` on `BUG-543`, `BUG-544`, `BUG-545`
- 证据坐标:
  - `tests/contracts/presets.spec.mjs` (3 new tests for `BUG-543`, `BUG-544`, `BUG-545`)
- 先红检查: Observed all 3 targeted tests fail RED (`R1=1`, `R2=1`, `R3=1`) prior to editing skills/templates.
- 未执行的检查: full suite `pnpm test` and `pnpm test:mutants` deferred to final settlement after Change 10 lands.

## Deviation Register

- none: `--skip-specs` cluster alignment restoring carrier conformance to existing `agent/orchestration` and artifact gates.

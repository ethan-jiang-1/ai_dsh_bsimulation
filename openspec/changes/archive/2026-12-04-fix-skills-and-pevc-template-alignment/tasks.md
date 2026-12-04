# Tasks

## 1. Align Lead/Validator skills and PEV-C templates with comparison & disposition gates

- [x] 1.1 Add 3 failing red regression tests (`BUG-497`, `BUG-512`, `BUG-513`) in `tests/contracts/presets.spec.mjs`
- [x] 1.2 Fix `candidate/SKILL.md`, `deliver/SKILL.md`, `pev-validate/SKILL.md`, `PEV-C/PLAN.template.md`, and `PEV-C/VALIDATE.template.md`
- [x] 1.3 Run `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: Lead `candidate`/`deliver` skills, Validator `pev-validate` skill, and scaffolded `PEV-C` templates checked against gate rules
- [x] 2.2 Falsifier: applying any card's reverse diff fails its named test in `tests/contracts/presets.spec.mjs` (`pnpm backlog:prove-red` RED -> GREEN)

## Delivery Record

- 外部行为: Shipped skills and PEV-C templates give exact gate-passing command ordering (`decide` before `advance`), exact section/header names (`Execution Readiness Summary`, `comparison_round`), accurate multi-member `--candidate <id>` instructions, and no dangling `step 2b` reference.
- 影响面: `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: skill prompt ordering drift / scaffold template header mismatch / stale cross-reference
- 选层理由: `tests/contracts/presets.spec.mjs` and `carrier-consistency.spec.mjs` parse the exact shipped markdown files and check them directly against exported gate schemas and command grammar.
- 台阶: 1
- 实际跑了什么: `presets.spec.mjs`, `carrier-consistency.spec.mjs` (`29/29`), `pnpm test:census -- --update`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test runtime/wt-fix/tests/contracts/presets.spec.mjs` -> `3/3` new tests fail before edits (`15 pass, 3 fail`)
- 未执行的检查: `pnpm export-dist`, `pnpm test:mutants --record-baseline`, `pnpm test:coverage`, and full `pnpm verify --strict-warnings` run immediately in final batch settlement step

## Deviation Register

- none: scoped to Batch C skill & template alignment (`BUG-497`, `BUG-512`, `BUG-513`)

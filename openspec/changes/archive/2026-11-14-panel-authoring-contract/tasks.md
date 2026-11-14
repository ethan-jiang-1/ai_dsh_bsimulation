# Tasks

## 1. Authoring contract

- [x] 1.1 Red: `tests/contracts/presets.spec.mjs` :: `the simulate skill names the four PANEL.md sections`
- [x] 1.2 Add the four labelled sections to `simulate/SKILL.md`
- [x] 1.3 Add the `panel/PANEL.md` scaffold skeleton
- [x] 1.4 Update the `expert-panel` requirement and keep the gate tests

## 2. Landing

- [x] 2.1 `pnpm backlog:prove-red BUG-059-panel-report-requires-labels`; record RED/GREEN
- [x] 2.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: The `simulate` skill and a new run's `panel/PANEL.md` state the four labelled sections; a labelled report passes the panel gate and a missing/placeholder section fails.
- 影响面: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md`, `tests/contracts/presets.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new skill contract test (RED before the skill change); the panel gate's empty/heading tests; `pnpm backlog:prove-red` for BUG-059 (RED then GREEN); `pnpm test` (160 files/1199 tests); `pnpm verify:fast`
- 证据坐标: `tests/contracts/presets.spec.mjs` :: `the simulate skill names the four PANEL.md sections`; `tests/lib/gates/artifact-gates.spec.mjs` :: `an empty PANEL.md fails the panel gate` / `a heading-style PANEL.md passes, but a placeholder report fails`; prove-red output
- 先红检查: the skill contract test failed before the simulated skill change; the reverse patch was re-run through `prove-red` and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation

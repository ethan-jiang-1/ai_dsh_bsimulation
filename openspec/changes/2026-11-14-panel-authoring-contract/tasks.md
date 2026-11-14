# Tasks

## 1. Authoring contract

- [ ] 1.1 Red: `tests/contracts/presets.spec.mjs` :: `the simulate skill names the four PANEL.md sections`
- [ ] 1.2 Add the four labelled sections to `simulate/SKILL.md`
- [ ] 1.3 Add the `panel/PANEL.md` scaffold skeleton
- [ ] 1.4 Update the `expert-panel` requirement and keep the gate tests

## 2. Landing

- [ ] 2.1 `pnpm backlog:prove-red BUG-059-panel-report-requires-labels`; record RED/GREEN
- [ ] 2.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: not collected
- 影响面: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md`, `tests/contracts/presets.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not collected
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: all — the change is not applied yet

## Deviation Register

- none: no deviation yet

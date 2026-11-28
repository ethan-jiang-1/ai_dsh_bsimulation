# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity` to `tests/lib/gates/gates.spec.mjs` and confirm RED before editing `src/` or templates.
- [x] 1.2 Update `checkChairConsistency` in `packages/bizsim-pack/src/lib/gates/panel.mjs`, create `packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md`, update `simulate/SKILL.md` & `synthesize/SKILL.md`, and run `pnpm surface:record`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check <run> --gate panel` passes on Chinese split/dissent `PANEL.md` and fails on Chinese false unanimity or `无` dissent; `ASSESSMENT.template.md` ships with brief markers.
- [x] 2.2 Falsifier: restore English-only `/\b(mixed|split)\b/` in `panel.mjs`; `gates.spec.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `checkPanel` accepts Chinese split/dissent `Consensus` phrasing (`分歧`/`分化`/`未达成一致`/`意见不一`/`保留意见`/`混合`) when verdicts differ while still rejecting Chinese false unanimity (`无分歧`/`无异议`/`全票一致`) and `无`/`无分歧`/`暂无` dissent; `ASSESSMENT.template.md` ships in `scaffold/templates/run/assessment/`, and `simulate`/`synthesize` skills state exact enum values and template paths.
- 影响面: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/gates.spec.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm surface:record`, `node --test tests/lib/gates/gates.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/lib/case/shipped-surface.e2e.mjs tests/lib/run/on-demand.e2e.mjs tests/checks/gates/document-only.test.mjs`, `pnpm typecheck`
- 证据坐标: `tests/lib/gates/gates.spec.mjs :: checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity`
- 先红检查: confirmed RED (`AssertionError: PANEL consensus must say mixed or split when the verdicts differ`) before fix; 92/92 PASS after fix
- 未执行的检查: live multi-agent run (deterministic fixture test covers gate contract)

## Deviation Register

- none: localized gate predicates + shipped assessment template/skill guidance | no deviation

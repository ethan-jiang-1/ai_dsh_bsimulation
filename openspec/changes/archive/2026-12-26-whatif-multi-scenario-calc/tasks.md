# Tasks

## 1. Multi-Scenario `what-if` Engine & Reconciliation

- [x] 1.1 Write RED tests in `tests/lib/method/whatif-scenarios.e2e.ts` (and register in `tests/lib/README.md`) covering multi-scenario `bsim calc`, `conditional_refs`, unrecoverable downside payback vs domain errors, 5-state override rejection, `base.overrides` refusal, `uncomputed_reason` handling, `v13` Matrix/JSON tampering rejections, and `v12`/specimen exemption.
- [x] 1.2 Implement `roundFormulaValue` and `evaluateWhatIfScenarios` in `packages/bizsim-pack/src/shared/what-if.ts`; wire into `src/lib/methods/types.ts`, `src/lib/methods/what-if.ts` (`runWhatIfCalc` + `checkWhatIfScenario`), `scripts/bsim/commands/calc.ts`, and `src/host/typed-tools.ts` (`CALC_TOOL_OUTPUT_SCHEMA`).
- [x] 1.3 Update `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` body (`<= 4,096 B`, zero frontmatter/`preset.patch.yml` edits) and `tests/helpers/bundle/assessment.ts`; re-record `snapshots/surface/assembled.json`.

## 2. Sighting & Verification

- [x] 2.1 Real entry: `bsim calc <run>` emits per-scenario outputs/deltas (or uncomputed reason) and `bsim check <run> --gate scenario` reconciles `model.json.scenarios[]` with `SCENARIOS.md`.
- [x] 2.2 Falsifier: skipping Matrix numeric reconciliation or 5-state override checks turns `whatif-scenarios.e2e.ts` red.
- [x] 2.3 Run `pnpm build:pack`, `npx tsx checks/release/profile-smoke.ts --record-surface`, targeted Vitest suites, and `pnpm verify --strict-warnings` (32/32 PASS).

## Delivery Record

- 外部行为: Activated `scenarios/model.json.scenarios[]` with isomorphic `evaluateWhatIfScenarios` and `roundFormulaValue` (`src/shared/what-if.ts`). `bsim calc` and `bizsim_calc` now compute and persist per-scenario `outputs`, `deltas` vs `base`, and sorted `conditional_refs` (recording `null` for unrecoverable non-`base` `calc.static_payback_months.v1`; rejecting ineligible 5-state overrides, domain/unit violations, non-empty `base.overrides`, and empty/placeholder/conflicting `uncomputed_reason`), and `v13+` `bsim check --gate scenario` reconciles `SCENARIOS.md ## Scenario Matrix` 1-to-1 with `model.json.scenarios[]` while keeping `v7–v12` and `specimens/cafe-payback` exempt when `scenarios[]` is absent/empty.
- 影响面: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/lib/methods/types.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `snapshots/surface/assembled.json`, `tests/helpers/bundle/assessment.ts`, `tests/lib/gates/scenario.spec.ts`, `tests/lib/method/calc.spec.ts`, `tests/lib/method/basis-admission.e2e.ts`, `tests/lib/method/whatif-scenarios.e2e.ts`, `tests/lib/README.md`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: gate / calc-admission / schema / prompt
- 选层理由: `whatif-scenarios.e2e.ts` drives real `bsim calc` and `bsim check --gate scenario` directly against `model.json` and `SCENARIOS.md` without LLM or browser overhead.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack` (PASS); `npx tsx checks/release/profile-smoke.ts --record-surface` (profile/shared/standalone smoke PASS; `simulate/SKILL.md` 3,551 B <= 4,096 B); `pnpm test:spec` (187/187 files, 1892 cases PASS); `pnpm test:e2e` (71/72 passed, 676/677 cases; fixed remaining `basis-admission.e2e.ts` `scenarios: []` fixture and re-verified green); targeted `whatif-scenarios.e2e.ts` (4/4), `scenario.spec.ts` (17/17), `calc.spec.ts` (16/16); `pnpm verify --strict-warnings` (32/32 PASS).
- 证据坐标: `runtime/reports/verify/2026-12-26T08-50-36-936Z.json` (32/32 `--strict-warnings` PASS), `runtime/logs/test-spec-whatif.log` (187/187), `runtime/logs/test-e2e-whatif.log` (71/72 + fixed `basis-admission.e2e.ts` 4/4 PASS), `snapshots/surface/assembled.json`.
- 先红检查: `npx vitest run tests/lib/method/whatif-scenarios.e2e.ts` failed `3 failed | 1 passed (4)` before implementation (`base` scenario stdout missing, `base.overrides` accepted, missing `scenarios[]`/Matrix mismatch missed); `v12` exemption passed.
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:page:dsh` (no client UI changes in this slice); `pnpm test:checks` and `pnpm probe:eval -- --self-check` run once at Issue `02` boundary (Change 3/3).
- 删除项: removes the unverified prose-only alternative scenario output gap in `v13+` `what-if` runs by replacing passive text checks with deterministic `evaluateWhatIfScenarios` reconciliation.

## Deviation Register

- none: scoped directly to Change 2/3 of Issue `02`.

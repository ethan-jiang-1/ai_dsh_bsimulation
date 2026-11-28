# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric` to `tests/lib/gates/scenario.spec.mjs` and verify RED before editing `src/`.
- [x] 1.2 Update `checkDerivedV6` in `packages/bizsim-pack/src/lib/gates/scenario.mjs`, update `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, and document the rule in `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` (+ `pnpm surface:record`).

## 2. Sighting

- [x] 2.1 Real entry: `bsim calc <run>` and `bsim check <run> --gate scenario` pass when `derived: []` with non-placeholder `derived_not_applicable_reason` and Markdown disclosure, and fail on placeholder or unstated omission.
- [x] 2.2 Falsifier: restore unconditional `if (rows.length === 0)` rejection in `scenario.mjs`; `scenario.spec.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: 当闭集 `calc.*` 公式不适用（如非 SaaS / 人民币案例），可在 `model.json` 中诚实声明 `derived: []` 与非占位 `derived_not_applicable_reason` 并在 `SCENARIOS.md` 的 `## Derived Metrics` 写出理由后通过 `bsim calc` 与 `--gate scenario`；若缺失理由、使用占位符或 `derived` 非空则继续 fail-closed。
- 影响面: `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/scenario.spec.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/scenario.spec.mjs tests/lib/method/calc.spec.mjs tests/checks/gates/document-only.test.mjs && pnpm typecheck`（以及此前已通过的 `cockpit-studio.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`）
- 证据坐标: `tests/lib/gates/scenario.spec.mjs :: non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric`
- 先红检查: `node --test --test-name-pattern="non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric" tests/lib/gates/scenario.spec.mjs` -> FAIL (`Derived Metrics has no row`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: dual-view `derived_not_applicable_reason` contract without widening `FORMULAS` | no deviation

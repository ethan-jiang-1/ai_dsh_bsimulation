# Proposal: scenario-derived-metrics-not-applicable

## Why

In non-SaaS / non-EUR cases (`BUG-315`), the closed calculator (`FORMULAS` in `calc.mjs`) has no matching domain formula (`revenue`, `cac`, `ltv`, `runway`, `human_efficiency`). Because `checkDerivedV6` in `packages/bizsim-pack/src/lib/gates/scenario.mjs` unconditionally fails on zero `## Derived Metrics` rows without any legitimate `not_applicable` escape hatch, high-discipline agents fabricated bogus mappings (`calc.cac.v1` with `EUR` ratios) just to clear `--gate scenario`.

## 可观察断言

- 入口: `./bin/bsim calc <run>` 与 `./bin/bsim check <run> --gate scenario`
- 看到: 当 `scenarios/model.json` 声明 `derived: []` 且给出非占位 `derived_not_applicable_reason`，同时 `scenarios/SCENARIOS.md` 的 `## Derived Metrics` 写明不适用说明时，`bsim calc` 正常退出 0 且 `check:scenario` 放行；缺少理由、使用占位符或仍声明了 `calc.*` 行却算错时门禁仍红。
- 反例: 若回退 `checkDerivedV6` 使其无条件报错 `Derived Metrics has no row`，`tests/lib/gates/scenario.spec.mjs` (`non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric`) 必红。

## What Changes

- Allow an empty `## Derived Metrics` table in `checkDerivedV6` (`packages/bizsim-pack/src/lib/gates/scenario.mjs`) only when `scenarios/model.json` declares `derived: []` plus a non-empty, non-placeholder `derived_not_applicable_reason` AND `SCENARIOS.md` `## Derived Metrics` contains a non-placeholder disclosure line; continue failing closed on placeholders, empty disclosures, or mismatched/corrupt `derived[]` rows.
- Print the `derived_not_applicable_reason` and exit `0` cleanly in `packages/bizsim-pack/scripts/bsim/commands/calc.mjs` when `model.derived` is `[]` with a valid reason.
- Document the honest `derived: []` + `derived_not_applicable_reason` option in `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` (+ `snapshots/surface/assembled.json`).
- 明确不做：不新增未经评估的行业专用闭集公式，也不放松任何已声明 `calc.*` 派生指标行的输入类型、单位或数值复算门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `scenario-model`: Allow an explicit, disclosed `derived_not_applicable_reason` when `derived: []` and closed formulas do not apply, while preserving strict deterministic checks whenever rows are present.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/scenario.spec.mjs`
- Compatibility: existing `## Derived Metrics` rows (`checkDerivedRow`) and legacy `v0..v5` checks remain unchanged; empty tables without explicit non-applicable disclosure still fail.
- Acceptance: `scenario.spec.mjs`, `calc.spec.mjs`, `cockpit-studio.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `document-only.test.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-315-scenario-gate-forces-bogus-closed-calc-metric`
- change_count: 1
- this_change: scenario-derived-metrics-not-applicable
- carried_issues: none
- why_this_many: One honest not-applicable contract shared between `checkDerivedV6` (`gates/scenario.mjs`), `bsim calc`, and the `simulate` skill.
- not_split_because: Gate enforcement, calculator CLI handling, and skill instruction govern the same `model.json` `derived_not_applicable_reason` field.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/scenario.mjs`
- seam: gate
- bounded question: How can non-SaaS / non-EUR cases pass `checkScenario` and `bsim calc` honestly without weakening deterministic recomputation on declared metrics?
- adjacent contracts: `calc.mjs`, `cockpit/studio.mjs`, `simulate` skill
- evidence seam: `tests/lib/gates/scenario.spec.mjs`
- not in scope: adding arbitrary expression evaluation or new domain formulas to `calc.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/scenario.mjs`
- discovery entry: `bsim check <run> --gate scenario` / `bsim calc <run>`
- earliest capture layer: `tests/lib/gates/scenario.spec.mjs`

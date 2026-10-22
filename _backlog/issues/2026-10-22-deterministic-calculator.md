# Issue: Add a deterministic calculator for scenario outputs

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old blueprint §4.8 required a small pure calculator (`src/lib/calc`) for
revenue, CAC, LTV, payback, runway, and break-even; the model should not do
mental math. The current repo has a `## Derived Metrics` table with a formula
string, but no calculator, no formula registry, and no arithmetic check. A model
can write `D1 x 1.2` and any output it likes.

Expected: a small pure calculator module with named formulas and unit tests; the
Derived Metrics row names a registered `formula_ref` and Basis inputs; the
scenario gate computes the output and fails a mismatch; the computed output is
derived, not narrated.

## 当前情况

- `packages/bizsim-pack/src/lib/` has no `calc` module.
- `docs/design/30-simulation-method.md` says “a deterministic calculator when
  one exists (there is none yet)”.
- `packages/bizsim-pack/src/lib/gates/scenario.mjs` checks that a Derived
  Metrics row has a non-empty formula, a `B-*` input, and an output; it does not
  know which formula is which or whether the output follows.
- `packages/bizsim-pack/workspace/templates/run/scenarios/SCENARIOS.md` has a
  `## Derived Metrics` table but no formula registry.
- `packages/bizsim-pack/workspace/templates/run/scenarios/model.json` already
  exists with `schema_version`, `drivers`, `scenarios`, but no derived metrics;
  the gate does not read it.
- The old evidence is the archived blueprint §4.8 (pure functions, unit tests,
  LLM does not hand-calculate) and §2.5 (deterministic method).
- The current `scenario-model` spec now requires the table but not a calculator;
  this issue is the next layer, not a regression.

## 决议

**A closed registry in `src/lib/calc.mjs` computes derived metrics from explicit
`B-*` inputs; `scenarios/model.json` is the machine view; the scenario gate
recomputes and compares. `bsim calc` is the convenience writer; no new tool in
v1.**

Decisions:

- **Formula set v1:** `calc.revenue.v1`, `calc.cac.v1`, `calc.ltv.v1`,
  `calc.runway.v1`. `payback` and `break-even` are added only when a real BP
  needs them; no speculative math library. The registry declares each formula’s
  parameter names, units, and decimal precision.
- **Formula identity:** a `formula_ref` such as `calc.revenue.v1` in the
  Derived Metrics table and in `model.json`; an unknown ref fails.
- **Inputs:** `model.json` maps each formula parameter to a `B-*` id, e.g.
  `{customers: "B-1", arpu: "B-2", retention: "B-3"}`. The value comes from
  `basis/basis.json`; a non-numeric or missing value fails. The Markdown
  `input_basis_refs` must name the same set. No hand-entered numbers in the
  calculator row.
- **Machine view:** add `derived: []` to `scenarios/model.json` with
  `{metric_id, formula_ref, inputs, output, unit, time_scope}`. The Markdown
  `## Derived Metrics` table is the human view; the gate cross-checks the rows.
- **`bsim calc <run>`:** reads `model.json` + `basis.json`, computes the outputs,
  writes them back to `model.json`, and never writes `state.json`. The Lead runs
  it through bash; the model does not hand-calculate. A new host tool is deferred
  until a real run shows the CLI is not enough.
- **Rounding/units:** the registry declares decimals and the expected unit; a
  mismatch between the table unit and the formula unit fails. Time scope is
  checked but not converted in v1.
- **Gate:** unknown `formula_ref` fails; missing/non-numeric `B-*` fails; the
  computed value differs from the JSON output fails; the JSON output differs
  from the Markdown output fails. The gate names the metric and both values.

## 方案与取舍

- Do not build a spreadsheet engine. A registry of pure functions with explicit
  inputs is enough; scenario sensitivity can call the same functions.
- Do not let the model evaluate arbitrary expressions. A closed registry avoids
  code injection and untraceable formulas.
- A Markdown formula string is human-readable but not executable; keep it for
  display and require a `formula_ref` for computation.
- `model.json` is chosen over parsing the Markdown formula: one documented
  machine view, one human view, the same pattern as `basis.json`/`BASIS.md`.
- A `calc` host tool is deferred: the Lead already has bash and the CLI; adding a
  tool adds prompt/schema surface before a real need. Revisit only if a run shows
  the model cannot use the CLI.
- Start with four formulas and add one only when a real BP needs it.

## 未决问题

None blocking. The change design owns the exact `model.json` shape, the numeric
parsing (currency/percent), and the per-formula rounding. The formula set is
fixed at four for v1; adding a formula is a later issue.

## 下一步

One `scenario-model` change. Red tests first:

- a Derived Metrics row with an unknown `formula_ref` fails;
- a row with a missing or non-numeric `B-*` input fails;
- a known formula + inputs computes the expected output (unit test for each of
  the four);
- a hand-written JSON output that differs from the computed value fails;
- a Markdown output that differs from the JSON output fails;
- `bsim calc` writes `model.json` and does not touch `state.json`.

Update `docs/design/30` (remove “there is none yet”; name the registry and the
four formulas), the `SCENARIOS.md` template, `scenarios/model.json`, and the
`basis`/`simulate` skills (`bsim calc` step).

## 验收标准

- `src/lib/calc.mjs` exports named pure functions with unit tests for each
  formula; each declares parameters, units, and decimals.
- The Derived Metrics table has a `formula_ref` that resolves to a registered
  function; unknown refs fail the scenario gate.
- Every formula input maps to an existing numeric `B-*`; a missing or non-numeric
  input fails and names the row and input.
- The computed output and the JSON/Markdown outputs agree; a mismatch fails and
  names both values.
- `bsim calc` writes only `scenarios/model.json`; it never writes `state.json`.
- `docs/design/30` and the scenario template name the registry and the four v1
  formulas.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  the unknown ref, the missing input, and the mismatch.

## 依赖与顺序

- Depends on: none hard. It can run in parallel with I2–I5 because it shares no
  gate or digest.
- Unlocks: I7 (candidate KPI/guardrail values are computed, not narrated).
- Must precede I7. A candidate minimum that enforces numbers without a
  calculator would force the model to hand-calculate.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-deterministic-calculator
- why_this_many: one calculator module and one scenario-gate binding; the
  formula registry is the same contract
- not_split_because: a calculator without a gate is unused; a gate without a
  calculator cannot verify an output
- landing_order: 1/1 (may run beside I2–I5; before I7)

## 落地关联

- change: `2026-10-22-deterministic-calculator` (archived 2026-10-22)

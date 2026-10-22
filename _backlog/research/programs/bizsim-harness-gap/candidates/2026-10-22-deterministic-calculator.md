# Issue: Add a deterministic calculator for scenario outputs

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old blueprint §4.8 required a small pure calculator (`src/lib/calc`) for
revenue, CAC, LTV, payback, runway, and break-even; the model should not do
mental math. The current repo has a `## Derived Metrics` table with a formula
string, but no calculator, no formula registry, and no arithmetic check. A model
can write `D1 x 1.2` and any output it likes.

Expected: a small pure calculator module with named formulas and unit tests; the
Derived Metrics table names a registered `formula_ref` and Basis inputs; the
scenario gate checks the reference and inputs; the computed output is derived,
not narrated.

## 当前情况

- `packages/bizsim-pack/src/lib/` has no `calc` module.
- `docs/design/30-simulation-method.md` says "a deterministic calculator when
  one exists (there is none yet)".
- `packages/bizsim-pack/src/lib/gates/scenario.mjs` checks that a Derived
  Metrics row has a non-empty formula, a `B-*` input, and an output; it does not
  know which formula is which or whether the output follows.
- `packages/bizsim-pack/workspace/templates/run/scenarios/SCENARIOS.md` has a
  `## Derived Metrics` table but no formula registry.
- The old evidence is the archived blueprint §4.8 (pure functions, unit tests,
  LLM does not hand-calculate) and §2.5 (deterministic method).
- The current `scenario-model` spec now requires the table but not a calculator;
  this issue is the next layer, not a regression.

## 未决问题

- Formula set v1: revenue (customers x ARPU x retention), CAC, LTV, payback,
  runway, break-even. Which are essential for a first BP? Start with four and
  add on demand.
- Formula identity: a `formula_ref` such as `calc.revenue.v1` in the table, and a
  registry in `src/lib/calc.mjs`; or a separate `scenarios/model.json` formula
  tree. The former is small and testable.
- Units/time scope: the calculator should return a number plus unit; the table
  already has `unit`/`time_scope`.
- Rounding/precision: define decimal places per formula; do not let the model
  choose.
- Should the gate execute the formula and compare the output, or only check that
  `formula_ref` exists and inputs are `B-*`? Comparing outputs needs a parser;
  a registry function with a JSON input is safer than parsing Markdown formulas.

## 下一步

One `scenario-model` change. Red tests:

- a Derived Metrics row with an unknown `formula_ref` fails;
- a row with no `B-*` input fails;
- a known formula + inputs computes the expected output (unit test);
- a hand-written output that differs from the computed value fails, if the gate
  compares.

## 方案与取舍

- Do not build a spreadsheet engine. A registry of pure functions with explicit
  inputs is enough; scenario sensitivity can call the same functions.
- Do not let the model evaluate arbitrary expressions. A closed registry avoids
  code injection and untraceable formulas.
- A Markdown formula string is human-readable but not executable; keep it for
  display and require a `formula_ref` for computation.
- Start with four formulas and add one only when a real BP needs it; avoid a
  speculative math library.

## 验收标准

- `src/lib/calc.mjs` exports named pure functions with unit tests.
- The Derived Metrics table has a `formula_ref` that resolves to a registered
  function; unknown refs fail the scenario gate.
- Every function takes explicit `B-*` inputs; a missing input fails.
- The computed output and the table output agree, or the gate names the
  difference; the model does not hand-calculate a settled number.
- `docs/design/30` and the scenario template name the registry and the four v1
  formulas.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-deterministic-calculator
- why_this_many: one calculator module and one scenario-gate binding; the
  formula registry is the same contract
- not_split_because: a calculator without a gate is unused; a gate without a
  calculator cannot verify an output
- landing_order: 1/1

## 落地关联

- change: none yet

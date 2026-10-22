# Design

## Context

`SCENARIOS.md` has a `## Derived Metrics` table with `metric_id | formula |
input_basis_refs | output | unit | time_scope`. The gate checks non-empty
strings, not arithmetic. `scenarios/model.json` exists with `schema_version`,
`drivers`, and `scenarios`, but the gate does not read it. No calculator module.

## Goals / Non-Goals

Goals: a closed pure-function registry; a machine `derived` view; a gate that
recomputes from `B-*` values and compares; `bsim calc` as the writer of computed
outputs; a v6 contract with legacy skip.

Non-goals: a spreadsheet or expression parser, a new host tool, a second
machine view, arbitrary constants, or a formula editor.

## Decisions

1. **Formulas v1:** `calc.revenue.v1` (`customers * arpu`),
   `calc.cac.v1` (`spend / customers`), `calc.ltv.v1`
   (`arpu * margin * lifetime_months`), `calc.runway.v1`
   (`cash / monthly_burn`). Each declares parameter names, a unit, and decimals.
   `payback`/`break-even` wait for a real BP.
2. **Registry:** `src/lib/calc.mjs` exports the registry and
   `computeMetric(formulaRef, values)`; a missing/extra parameter or a
   non-finite value throws a named error. No `eval`, no arbitrary expression.
3. **Machine view:** `scenarios/model.json` gains
   `derived: [{metric_id, formula_ref, inputs: {param: "B-*"}, output, unit,
   time_scope}]`. The Markdown table is the human view; both name the same
   metrics.
4. **Inputs:** each input value is a `B-*` id; the gate reads the numeric
   `value` from `basis/basis.json` (commas stripped; a unit is not converted).
   A missing/non-numeric input fails. The Markdown `input_basis_refs` names the
   same ids.
5. **Gate:** for v6+, `formula_ref` resolves; the JSON and Markdown outputs equal
   the computed value at the formula’s decimals; the unit equals the registry
   unit; every row/entry pair exists. A mismatch names the metric and both
   values. For v<6, the old formula-string check remains.
6. **`bsim calc`:** reads `model.json` + `basis.json`, computes each entry,
   writes the outputs to `model.json`, and never writes `state.json`. The Lead
   runs it, then writes the Markdown table; the gate cross-checks.
7. **No new host tool:** the Lead has bash and the CLI. A tool face is deferred
   until a real run shows the CLI is not enough.
8. **Version:** v6; legacy runs keep the old check.

## Alternatives

- **Parse the Markdown formula:** a formula language is an injection and
  traceability risk; a closed registry is testable. Rejected.
- **A spreadsheet engine:** far more than four formulas need. Rejected.
- **Numeric constants in `inputs`:** breaks the B-* evidence chain; every input
  is a source-backed value. Rejected.
- **A `calc` tool:** adds prompt/schema surface before a real need; the CLI is
  enough for v1. Rejected.

## Risks / Trade-offs

- Numeric parsing of `basis.json` strings is unit-blind; the formula unit is
  declared, and a unit mismatch is caught by the table, not converted.
- The fixture Basis has one value; the tests use it twice for a valid runway
  formula. A real BP should supply distinct inputs.
- Rounding is per formula; the gate compares at that precision, not exact floats.
- A v6 run without `model.json` fails; the template ships the empty `derived`
  array and the helper writes it.

## Migration Plan

New runs are v6. v0–v5 runs keep the old formula-string check and skip the
calculator. No migration; a run that needs the calculator starts a new run.

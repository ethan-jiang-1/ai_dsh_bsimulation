# Proposal: 2026-10-23-calc-cny-efficiency

## Why

The real T-004 acme v9 run is blocked at the scenario layer. The v6+ gate
requires a `## Derived Metrics` row with a registered `formula_ref` and numeric
`B-*` inputs; the deterministic calculator registers only EUR SaaS formulas
(`revenue`, `cac`, `ltv`, `runway`). The case's decision-critical metric is 人效
= 营业收入 ÷ 人数 in `CNY/person`. Using an EUR formula would fake the currency;
hand-writing the output would bypass the gate. This is a real product gap found
by a real BP, not a reason to weaken the gate.

## What Changes

- Register `calc.human_efficiency.v1`: parameters `revenue`, `headcount`; unit
  `CNY/person`; decimals `0`; compute `revenue / headcount`.
- Keep the calculator closed and deterministic: no arbitrary expression
  evaluator, no extra parameters, no silent zero on a missing input.
- Add the keyless formula test; the v9 acme scenario can name this formula with
  `B-004` (revenue) and `B-005` (headcount), and the scenario gate computes
  250000 without a hand-written output.
- Fix `bsim calc` to skip non-numeric `B-*` values (rules/statements/gaps), as the
  scenario gate already does; it fails only when a derived input is missing or
  non-numeric. The command and the gate share one numeric-basis helper.
- Leave the existing EUR formulas and their units/decimals unchanged.

明确不做：no currency conversion/FX assumption, no generic expression engine, no
change to the scenario gate, no run-bundle writes.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `scenario-model`: the closed calculator registry includes a CNY
  human-efficiency formula.
- `run-protocol`: `bsim calc` skips non-numeric basis values and fails only a
  named derived input.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`,
  `packages/bizsim-pack/src/lib/gates/scenario.mjs`,
  `tests/lib/calc.test.mjs`, `openspec/specs/scenario-model/spec.md`,
  `openspec/specs/run-protocol/spec.md`, and the T-004 scenario run.
- Compatibility: additive formula; existing formulas, units, decimals, and the
  scenario gate are unchanged. The command's numeric filtering matches the
  gate; existing runs keep their outputs.
- Acceptance: `computeMetric('calc.human_efficiency.v1', { revenue: 200000000,
  headcount: 800 })` returns 250000 `CNY/person`; missing/extra/non-numeric
  inputs fail; `bsim calc` computes M-1 on the acme Basis while skipping its
  non-numeric rule rows; `pnpm test`/`pnpm verify` green; the acme scenario
  gate passes.

## Decomposition

- source_issue: `2026-10-23-calc-cny-efficiency`
- change_count: 1
- why_this_many: one formula, one command-filter fix, and their tests; the
  scenario uses both immediately.
- not_split_because: a formula without the test is unverified, and the test
  without the documented contract would leave the registry's intent implicit.
- landing_order: 7 (T-004 unblock)

## Change Focus

- primary owner: `scenario-model`
- seam: gate
- bounded question: can a CNY human-efficiency metric enter the v9 derived-metric
  gate without faking the unit or hand-writing the number? yes, with one narrow
  registered formula.
- adjacent contracts: `run-protocol` (bsim calc/gate; the command filter is part
  of this change), `host-boundary` (no import)
- evidence seam: the real T-004 run blocked at `scenario`; the formula test
- not in scope: FX conversion, a general expression engine, other currencies,
  the scenario gate, the run bundle
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: one narrow formula; no fake unit; existing formulas unchanged;
  the scenario gate stays closed-registry.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/scenario-model/spec.md`; the calculator is the
  carrier
- discovery entry: `_backlog/bugs/2026-10-23-calc-cny-efficiency.md` → this
  change → the scenario-model spec
- earliest capture layer: the formula unit test and the scenario gate

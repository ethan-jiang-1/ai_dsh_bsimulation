# Simulation method

> Read when: you are building a Basis, a scenario model, or a brief.

**BP in, decision brief out.** The method is designed to be falsifiable, not to
look impressive.

## 1. BP intake

Extract four kinds of things:

- `claim` — a statement about the market, customer, product, or plan;
- `number` — a figure with unit, time scope, and source;
- `assumption` — a condition the plan needs but does not prove;
- `gap` — something the plan does not say.

No silent completion: a missing number is `missing`, never a default.

## 2. Simulation Basis (B-*)

One row per simulation-relevant item:

```text
basis_id | role | source_ref | value_kind | value | unit | time_scope |
materiality | use_mode | status | confidence | route_or_revisit | frame_ref
```

- `role`: `bp_claim`, `bp_number`, `assumption`, `constraint`, `market_fact`,
  `operating_rule`, `decision_preference`, `evidence_gap`, `derived_metric`.
- `materiality`: `decision_critical`, `scenario_material`, `supporting`.
- `use_mode`: `base`, `scenario`, `sensitivity`, `blocked`.
- `status`: `usable`, `conditional`, `missing`, `conflicting`, `stale`,
  `excluded`.

Only `usable` can enter `base`. `conditional` cannot use `use_mode: base`;
it needs `scenario`/`sensitivity` plus a revisit route, and deterministic
calculations emit sorted `conditional_refs` whenever they read it. `missing`,
`conflicting`, `stale`, and `excluded` must use `use_mode: blocked` on v13+
runs and all five ineligible states (`missing`, `conflicting`, `stale`,
`excluded`, `blocked`) are rejected by `bsim calc` and omitted from Studio
`numericBasis`. Author `basis/basis.json` as the single structured input
source, advance to `basis`, then project `## Basis Items` before freeze via
`bsim basis <run> --write` (v13+ checks normalized `value`, `unit`, and
`time_scope` agreement across both views; `v7–v12` stay exempt).

### Sources (SRC-*)

`basis/sources.json` is the source ledger; `BASIS.md ## Sources` mirrors the
same ids. A row's `source_ref` is one or more `SRC-*` ids, never free text.
Fields: kind, locator, owner, sha256/`not_available`, readiness, sensitivity.
A `secret` source is refused; a `restricted` source blocks web for the whole run.
A captured public research result enters as `kind:url`, `readiness:reference_only`,
`sensitivity:public`, with its response hash; `bsim research accept` at `reviewed`
with a `DEC-*` reviewer makes it `evidence_ready`. Readiness is review state, so
the frozen Basis digest canonicalizes it out; the ledger identity (locator, hash,
owner, sensitivity) stays frozen.
`## Coverage` records `required|useful` × `available|partial|missing`; a
required+missing row needs a route. The Basis digest includes the ledger. A
`constraint`/`decision_preference` row cites `frame_ref` `FC-*`/`DP-*`; the
basis gate resolves it against the H0 frame.

## 3. Driver tree

Minimum four groups:

- revenue: customers × ARPU × retention;
- cost: fixed / variable / CAC;
- cash: runway, collection period;
- delivery: capacity, fulfillment, headcount.

Each node: id, formula/relation, input B-* refs, output, unit, time scope,
sensitivity. Driver-tree relations state their formula, while every v6+
`## Derived Metrics` row must name a closed `formula_ref` from the
deterministic registry (`calc.revenue.v1`, `calc.cac.v1`, `calc.ltv.v1`,
`calc.runway.v1`, `calc.human_efficiency.v1`,
`calc.unit_contribution_after_fixed.v1`, `calc.static_payback_months.v1`,
`calc.breakeven_daily_units.v1`, `calc.target_payback_daily_units.v1`); the model does not do mental math. Computed outputs are recorded in a
`## Derived Metrics` table with `metric_id`, `formula`, `formula_ref`,
`input_basis_refs`, `output`, `unit`, `time_scope`, and mirrored in
`scenarios/model.json` with each parameter mapped to a `B-*`. `bsim calc`
computes the outputs; the scenario gate recomputes and compares. A driver's
formula is not a substitute for a derived-metric row.

## 4. Scenarios (S-*)

At least `base`; add `upside` / `downside` when uncertainty matters. A base-only
matrix is legal when its row carries a non-empty `no_alternative_reason`;
otherwise name the alternative. Each row: purpose, driver values, delta from
base, outputs, sensitivity, observable trigger, human decision owner. Scenarios
are not "optimistic/pessimistic" labels; they must have triggers and decision
rules.

### 4.1 Multi-period cashflow sandbox (`multi-period-cashflow`)

BizSim ships two registered deterministic sandboxes: `what-if` and `multi-period-cashflow`.

- **Selection criteria (H0 routing)**: choose `multi-period-cashflow` (`bsim init --method multi-period-cashflow`)
  when the decision hinges on **3–60 monthly or quarterly periods** — ramp-up, phased CapEx or store rollout,
  cash trough / peak funding need, receivable/payable working-capital lag (`ar_days`/`ap_days`), or multi-strategy
  TCO. Default to `what-if` for steady-state single-period unit economics, static payback, or runway/LTV/CAC checks.
- **Artifact & basis admission (`eligibleBasisForCalc`)**: `scenarios/timeseries.json` (`bizsim-timeseries/1`)
  stores uniform `currency`, `period_unit` (`month` or `quarter`), `horizon_periods` (`3..60`),
  `opening_cash_basis_ref`, optional `safety_buffer_basis_ref`, and `strategies[]` (always including `base`).
  `opening_cash_basis_ref`, `safety_buffer_basis_ref`, and non-empty `strategy.basis_refs[]` pass through
  `eligibleBasisForCalc`: all five ineligible states (`missing`, `conflicting`, `stale`, `excluded`, and
  `use_mode: blocked`) are rejected. Whenever a calculation relies on `conditional` basis items, `bsim calc`
  surfaces sorted `conditional_refs` on `MethodCalcResult`, affected metric outputs, and `computed.conditional_refs`
  (enforced on `v13+`; `v12` optional compat). Optional `assumptions_note` (top-level and per-strategy) documents
  ramp/curve assumptions aligned with `SCENARIOS.md` without forcing 60 per-period `B-*` rows.
- **Payback honesty (`payback_kind`)**: each strategy summary emits
  `payback_kind: 'recovered' | 'positive_from_start' | 'unrecovered'` (required on `v13+`; optional on `v12`):
  - `recovered`: cumulative net cash dipped below zero and later recovered to `>= 0` through horizon end
    (`payback_period` is the recovery period index).
  - `positive_from_start`: active operations never had cumulative net outflow (`payback_period` is `null` rather
    than a misleading `1`; `cf.payback_period.v1` is omitted from calc outputs).
  - `unrecovered`: cumulative net cash dipped without recovering (or had zero activity); `payback_period` is `null`.
- **Working-capital sensitivity (`CashflowLevers.arDaysDelta`)**: the shared evaluator accepts optional finite
  `arDaysDelta`, applied **only** to periods whose original `ar_days > 0` and clamped strictly to `[0, 365]` so
  sensitivity sweeps never violate `assertUnitDays` or alter cash-only (`ar_days` omitted or `0`) periods.
- **Derived metrics**: `cf.min_cash.v1`, `cf.cash_trough_period.v1`, `cf.peak_funding_need.v1`,
  `cf.payback_period.v1`, `cf.cumulative_net_cash.v1`, `cf.ending_cash.v1`, and `cf.tco_total.v1` share identical
  arithmetic across Node and browser `CashflowLab`.

## 5. Judgments (D-*)

Each material claim gets a D-ID with id, claim, basis/evidence refs, confidence,
impact, status (`draft|accepted|revised|rejected`), reviewer, and plan effect.
An accepted/revised D-ID cites at least one `evidence_ready` `SRC-*` and a
`DEC-*` or `human:<name>` reviewer. Only accepted/revised D-IDs support settled
conclusions; a draft/rejected row never does. FINAL’s outcome is the disposition
(`adopt`→adopted, `revise`→revised, `alternative`→alternative,
`reject`→rejected), and its source map names the B/D/DEC used.

## 6. Red team and panel

Red team produces failure modes: `mode`, `trigger`, `early_signal`, `impact`,
`mitigation`, `kill_criterion`. Panelists give independent verdicts against a
pre-registered rubric. The chair synthesizes consensus/dissent and never
averages verdicts.

## 7. Decision brief

The final brief has: one-minute summary, decision question, BP basis and fragile
assumptions, scenario table, key judgments, expert panel, red team, risks and
triggers, 90-day actions, evidence map, human decision record, open gaps.

For v9+, the first block is the rendered `## Decision brief` from
`assessment/DECISION.json` in place of the one-minute summary; the other
sections stay. The brief gate reads the JSON and rejects a placeholder region,
and readiness is derived rather than authored.

A good brief answers three questions: what does the conclusion depend on; what
happens if the key assumption is wrong; what signal says stop/change/double
down.

## See also

- Basis contract: [artifacts/basis spec](../../openspec/specs/artifacts/basis/spec.md)
- Scenario contract: [artifacts/scenarios spec](../../openspec/specs/artifacts/scenarios/spec.md)
- Brief contract: [artifacts/decision-brief spec](../../openspec/specs/artifacts/decision-brief/spec.md)

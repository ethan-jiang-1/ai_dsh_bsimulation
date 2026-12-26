## MODIFIED Requirements

### Requirement: Derived metrics use a registered formula

Every declared `## Derived Metrics` row SHALL name a closed-registry `formula_ref` (including `calc.human_efficiency.v1` in `CNY/person` and the four unit-payback formulas) and a matching `scenarios/model.json` entry mapping parameters to `B-*` inputs. The scenario gate SHALL recompute from numeric Basis values and verify Markdown output, JSON output, and unit match; unknown refs, invalid parameters, arbitrary expressions, or output mismatches SHALL fail.

#### Scenario: Registered formula matches computed output while unknown ref or narrated mismatch fails

- **WHEN** a row uses `calc.runway.v1`, `calc.human_efficiency.v1` (`revenue=200000000`, `headcount=800` → `250000 CNY/person`), or the four unit-payback formulas (`calc.unit_contribution_after_fixed.v1`, `calc.static_payback_months.v1`, `calc.breakeven_daily_units.v1`, `calc.target_payback_daily_units.v1` on `capex=850000`, `daily_units=240`, `unit_price=26`, `operating_days=30`, `gross_margin=0.64`, `monthly_fixed_cost=75000`, `target_payback_months=14` → `44808 CNY/month`, `18.97 months`, `151 units/day`, `272 units/day`) versus an unknown `calc.nope.v1` or a mismatched Markdown output
- **THEN** matching registered calculations pass, while unknown refs or output mismatches fail naming the ref and values

### Requirement: Deterministic calculator validates numeric Basis inputs

`bsim calc` and the scenario gate SHALL extract numeric `B-*` values from `basis/basis.json`, reject non-numeric, missing/extra, or non-finite values, enforce sign domains (`cash/spend/revenue/customers/arpu/lifetime/daily_units/price/fixed/capex >= 0`; `burn/headcount/days<=31/target > 0`; `margin in [0,1]`; strict denom `> 0`), and fail closed on currency, scale, period, fixed-currency, or non-positive payback mismatches.

#### Scenario: Non-numeric or missing Basis inputs fail with named parameter errors

- **WHEN** `bsim calc` runs against a `basis.json` containing rules/gaps or receives `null`, `""`, `true`, `[]`, or missing parameters
- **THEN** qualitative items are skipped safely during extraction and invalid formula parameters fail with explicit parameter diagnostics

#### Scenario: Mixed currencies, non-physical signs, or scaled precision-collapsing units fail closed

- **WHEN** `calc.runway.v1` receives `EUR` cash with `JPY/month` burn or negative `cash` and negative `monthly_burn`, or `calc.human_efficiency.v1` receives `M EUR` or `万元` revenue, or unit-payback formulas receive currency-less money units, missing periods, mixed currencies, scaled units (`万元`, `kCNY`), non-monthly fixed costs, non-daily counts, non-ratio margins, `operating_days > 31`, `gross_margin > 1`, `target_payback_months <= 0`, or non-positive contribution in `calc.static_payback_months.v1`
- **THEN** both `bsim calc` and `bsim check --gate scenario` fail closed naming the currency/scale mismatch, invalid parameter domain, or non-finite payback

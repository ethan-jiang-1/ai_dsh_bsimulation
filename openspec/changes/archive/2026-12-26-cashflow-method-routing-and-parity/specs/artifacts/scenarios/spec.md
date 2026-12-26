## MODIFIED Requirements

### Requirement: Multi-period cashflow method computes deterministic trajectories and validates accounting conservation

The `multi-period-cashflow` method SHALL evaluate `3..60` monthly/quarterly trajectories in `scenarios/timeseries.json`, enforce `eligibleBasisForCalc` with `conditional_refs` parity and optional `assumptions_note`, emit `payback_kind` (`recovered|positive_from_start|unrecovered`, required `v13+`, `payback_period: null` unless recovered), clamp `arDaysDelta` to `[0,365]` on `ar_days > 0` periods, and fail closed on conservation or unit mismatches.

#### Scenario: Deterministic multi-strategy calculation and crux reference validation pass

- **WHEN** a case initialized with `multi-period-cashflow` runs `bsim calc`, validates `scenarios/timeseries.json` (`bizsim-timeseries/1`) and `scenarios/SCENARIOS.md` via `bsim check --gate scenario` and `structure`, and cites `cf.*.v1` in `DECISION.json`
- **THEN** all period trajectories satisfy ending-cash conservation, summary metrics match identical shared calculations, `scenario` and `structure` gates pass, and `DECISION.json` crux validation accepts `cf.*.v1` references

#### Scenario: Tampered conservation, missing strategy rows, or mixed currency/scale units fail closed

- **WHEN** `scenarios/timeseries.json` breaks `ending_cash[t] == ending_cash[t-1] + net_cash_flow[t]`, omits `computed` or a `Scenario Matrix` strategy row, mixes currencies or scaled units (`万元`, `M EUR`), or passes an unaligned period unit
- **THEN** calculation and `bsim check --gate scenario` fail closed naming the failing period, unit mismatch, or missing field without mutating `BASIS.md`

#### Scenario: Basis admission, honest payback_kind, clamped arDaysDelta, and optional assumptions_note

- **WHEN** a `v13+` `multi-period-cashflow` run references ineligible or `conditional` `B-*` items, has zero cumulative net outflow, applies extreme `arDaysDelta`, or sets `assumptions_note`
- **THEN** ineligible refs fail closed, `conditional_refs` propagate to metrics and `computed`, no-outflow emits `payback_kind: 'positive_from_start'` with `payback_period: null`, `arDaysDelta` clamps `[0, 365]` only on `ar_days > 0` periods, and `assumptions_note` round-trips cleanly

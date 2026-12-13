# scenarios Delta

## ADDED Requirements

### Requirement: Multi-period cashflow method computes deterministic trajectories and validates accounting conservation

The `multi-period-cashflow` simulation method SHALL deterministically evaluate `3..60` monthly or quarterly cashflow trajectories across `base` and competing strategies in `scenarios/timeseries.json`, compute registered `cf.*.v1` metrics identically across Node and client layers, and fail closed on conservation errors, missing `Scenario Matrix` entries, or currency/scale/period mismatches.

#### Scenario: Deterministic multi-strategy calculation and crux reference validation pass

- **WHEN** a case initialized with `multi-period-cashflow` runs `bsim calc`, validates `scenarios/timeseries.json` (`bizsim-timeseries/1`) and `scenarios/SCENARIOS.md` via `bsim check --gate scenario` and `structure`, and cites `cf.*.v1` in `DECISION.json`
- **THEN** all period trajectories satisfy ending-cash conservation, summary metrics match identical shared calculations, `scenario` and `structure` gates pass, and `DECISION.json` crux validation accepts `cf.*.v1` references

#### Scenario: Tampered conservation, missing strategy rows, or mixed currency/scale units fail closed

- **WHEN** `scenarios/timeseries.json` breaks `ending_cash[t] == ending_cash[t-1] + net_cash_flow[t]`, omits `computed` or a `Scenario Matrix` strategy row, mixes currencies or scaled units (`万元`, `M EUR`), or passes an unaligned period unit
- **THEN** calculation and `bsim check --gate scenario` fail closed naming the failing period, unit mismatch, or missing field without mutating `BASIS.md`

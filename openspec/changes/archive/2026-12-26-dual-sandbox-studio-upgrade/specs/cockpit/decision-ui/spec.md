## MODIFIED Requirements

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render token-native evidence visuals, provenance hover cards, a read-only `WhatIfLab` with scenario preset pills and non-slider override badges, and an `IterationDiffCard` when `iteration >= 2` and `iterationDiff.available` — never mutating case files, flagging unachievable payback honestly, and judging target payback from unrounded values.

#### Scenario: Decision Studio renders visuals, provenance hover, and draft-only What-If

- **WHEN** Decision Studio mounts for a case with Studio projection data (including optional declared `model.drivers` and unit-payback formulas)
- **THEN** SVG tornado, panel matrix, provenance hover cards, and draft-only What-If controls render without mutating any case file, respect validated driver bounds, flag unachievable payback in localized copy when net contribution is non-positive, and judge payback target attainment from unrounded values

#### Scenario: WhatIfLab renders preset pills and IterationDiffCard compares consecutive rounds

- **WHEN** `WhatIfLab` mounts with `model.scenarios[]` or Decision Studio renders at `iteration >= 2` with `iterationDiff.available`
- **THEN** clicking a scenario pill moves sliders and tags non-slider overrides read-only, `IterationDiffCard` shows basis/metric/panel/decision changes cleanly in both `zh` and `en`, and `cafe-payback` keeps 3 core sliders intact

### Requirement: Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS

`STUDIO_LABS` SHALL register `'multi-period-cashflow'` to render `CashflowLab` with read-only SVG trajectories, KPI metrics, risk badges, interactive per-period readouts, profitable-yet-cash-strained insight, `basis_refs`/`conditional_refs` chips, honest `payback_kind` wording, three core sliders, and a conditional 4th `arDaysDelta` slider when `ar_days > 0` or `ap_days > 0`.

#### Scenario: Multi-period Studio view renders accessible bilingual cashflow visuals and draft-only controls

- **WHEN** Decision Desk renders a `multi-period-cashflow` studio projection in `zh` or `en` and the user adjusts read-only levers or clicks Reset or Ask
- **THEN** `CashflowLab` renders multi-strategy SVG paths, localized KPI columns, and labelled sliders using `--dsw-*` tokens, recomputes metrics identically to the shared engine without file writes, passes structural accessibility checks, and leaves `what-if` cases rendering `WhatIfLab`

#### Scenario: CashflowLab renders risk badges, interactive readouts, honest payback_kind, and conditional AR slider

- **WHEN** `CashflowLab` renders a `positive_from_start` or buffer-breaching strategy with or without `ar_days > 0`
- **THEN** it shows the matching risk badge, interactive per-period readout, profitable-yet-cash-strained banner when triggered, `basis_refs`/`conditional_refs` chips, honest `payback_kind` copy (never "Not reached" for `positive_from_start`), and the 4th AR-days slider strictly when `ar_days > 0` or `ap_days > 0`

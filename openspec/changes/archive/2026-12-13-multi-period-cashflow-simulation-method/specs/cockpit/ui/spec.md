# ui Delta

## ADDED Requirements

### Requirement: Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS

`STUDIO_LABS` SHALL register `'multi-period-cashflow'` to render `CashflowLab`, displaying read-only multi-strategy cash-balance SVG trajectories, KPI comparison metrics (`min_cash`, trough, funding need, payback, cumulative net cash, TCO), and three sensitivity sliders in both `zh` and `en` using theme tokens without mutating case files.

#### Scenario: Multi-period Studio view renders accessible bilingual cashflow visuals and draft-only controls

- **WHEN** Decision Desk renders a `multi-period-cashflow` studio projection in `zh` or `en` and the user adjusts read-only levers or clicks Reset or Ask
- **THEN** `CashflowLab` renders multi-strategy SVG paths, localized KPI columns, and labelled sliders using `--dsw-*` tokens, recomputes metrics identically to the shared engine without file writes, passes structural accessibility checks, and leaves `what-if` cases rendering `WhatIfLab`

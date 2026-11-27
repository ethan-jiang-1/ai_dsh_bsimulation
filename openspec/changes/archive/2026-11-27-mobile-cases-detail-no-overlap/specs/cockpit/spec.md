## MODIFIED Requirements

### Requirement: Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow

`SURFACE_CSS` and `CaseDetailPane` SHALL keep `.bsim-button` non-wrapping (`white-space: nowrap; flex-shrink: 0`), expand `.bsim-search-row` children to full width, render `.bsim-footer` cleanly without sticky clipping, truncate narrow headers cleanly, and configure `@media (max-width: 820px)` `.bsim-cases-page` as non-overlapping flex column layout with single-pane detail drill-down.

#### Scenario: Surface styles hold across narrow desktop, split pane, and 390px widths

- **WHEN** `SURFACE_CSS` and `CaseDetailPane` render across `1280px`, narrow split-pane, and `390px` mobile breakpoints
- **THEN** `.bsim-button` avoids vertical text wrapping, `.bsim-search-row > *` fills container width, `.bsim-footer` omits `position: sticky`, narrow headers/tabs avoid overlapping, and `@media (max-width: 820px)` enables vertical scroll with `overflow-x: hidden` and zero hex colors

#### Scenario: Mobile 390px selected detail view avoids overlapping master cards

- **WHEN** a case is selected (`.bsim-cases-page--detail`) at `<= 820px`
- **THEN** `@media (max-width: 820px)` sets flex-column layout with non-compressing rows and hides `.bsim-cases-master` so `.bsim-cases-detail` cannot overlap card buttons

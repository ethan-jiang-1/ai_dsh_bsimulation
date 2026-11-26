# Delta for cockpit

## ADDED Requirements

### Requirement: Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow

`SURFACE_CSS` and `CaseDetailPane` SHALL keep `.bsim-button` non-wrapping (`white-space: nowrap; flex-shrink: 0`), expand `.bsim-search-row` children to full width (`width: 100%`), render `.bsim-footer` in normal non-sticky flow without an opaque mismatched backdrop, allow `.bsim-header-id`/`.bsim-header-level`/`.bsim-seg-tabs` to shrink/scroll without overlap in narrow split panes, and allow `@media (max-width: 820px)` `.bsim-cases-page` to stack and scroll cleanly without horizontal overflow.

#### Scenario: Surface styles hold across narrow desktop, split pane, and 390px widths

- **WHEN** `SURFACE_CSS` and `CaseDetailPane` render across `1280px`, narrow split-pane, and `390px` mobile breakpoints
- **THEN** `.bsim-button` avoids vertical text wrapping, `.bsim-search-row > *` fills container width, `.bsim-footer` omits `position: sticky`, narrow headers/tabs avoid overlapping, and `@media (max-width: 820px)` enables vertical scroll with `overflow-x: hidden` and zero hex colors

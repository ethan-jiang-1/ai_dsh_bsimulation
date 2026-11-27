# Delta for cockpit

## ADDED Requirements

### Requirement: Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles

`SURFACE_CSS` SHALL constrain `.bsim-segmented [role="tablist"]` to single-line horizontal scroll (`flex-wrap: nowrap; overflow-x: auto; max-width: 100%`) with `.bsim-segmented [role="tab"]` kept non-wrapping (`white-space: nowrap; flex-shrink: 0`), and SHALL keep `.bsim-header-id > svg` and `.bsim-header-title` non-shrinking (`flex-shrink: 0` without title ellipsis) while `.bsim-header-level` absorbs horizontal overflow.

#### Scenario: Narrow right-sidebar split pane displays Process header and SegmentedTabs

- **WHEN** `SURFACE_CSS` renders `SegmentedTabs` and `SurfaceHeader` inside a narrow cockpit split pane
- **THEN** `[role="tablist"]` scrolls horizontally on one line without wrapping tabs, and short localized titles such as `过程` remain untruncated while `.bsim-header-level` absorbs remaining shrink pressure

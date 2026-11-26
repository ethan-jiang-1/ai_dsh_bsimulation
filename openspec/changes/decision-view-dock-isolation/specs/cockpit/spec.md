# Delta for cockpit

## ADDED Requirements

### Requirement: DecisionView suppresses CaseProgressDock and SURFACE_CSS prevents dock translucency overlap

While `DecisionView` is active, `CaseProgressDock` SHALL return `null` through shared ref-counted state (`retainDecisionView` / `useDecisionViewActive`), and `SURFACE_CSS` SHALL configure `.bsim-dock` with an opaque background token (`var(--dsw-alias-bg-module-platform)`), a `:has(.bsim-view)` hide rule, and increased bottom padding on `.bsim-view`.

#### Scenario: Active DecisionView suppresses dock overlap and opaque styling holds in chat mode

- **WHEN** a bound session mounts both `CaseProgressDock` and `DecisionView`
- **THEN** `CaseProgressDock` hides (`null`) while `DecisionView` is mounted
- **AND** `SURFACE_CSS` styles `.bsim-dock` with `var(--dsw-alias-bg-module-platform)`, declares `:has(.bsim-view)` dock hiding, and gives `.bsim-view` bottom clearance

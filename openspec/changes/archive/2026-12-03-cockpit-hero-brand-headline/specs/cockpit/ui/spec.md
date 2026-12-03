# Delta Specification: cockpit/ui

## MODIFIED Requirements

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand the sidebar and blank-session hero bilingually without editing `vendor/dsh` or owning `document.title`, delegate controls to DSH primitives with fallback, prevent overlapping docks under Decision view, keep single-line tabs and 390px overflow-free layout, expose `aria-expanded` on toggles, and close popovers on `Escape` or outside clicks.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the `conversation.hero.brand.mark` slot renders the BizSim mark and localized `hero.headline` + `hero.badge` copy (`商业推演工作台` / `Business Simulation` and `BizSim`), hides the host's adjacent default `.titleGroup` via `[data-slot="conversation.hero.brand.mark"]` CSS without touching `vendor/dsh`, and cleanly removes its stylesheet and slot entry upon `dispose()`

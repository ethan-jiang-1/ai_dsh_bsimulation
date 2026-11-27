# Delta for cockpit

## ADDED Requirements

### Requirement: Client activation avoids un-injected Cordis proxy property reads and marks AskOptions fold toggles with aria-expanded

Client activation and deferred `ctx.inject` callbacks SHALL read optional host services such as `uiWorkspace` via `get(...)` rather than falling back to direct property reads on a strict Cordis `Proxy`, and `AskOptions` fold toggle buttons SHALL carry `aria-expanded` matching their collapsed or expanded state.

#### Scenario: Strict Cordis Context activation and AskOptions fold button aria-expanded

- **WHEN** `apply(ctx)` activates against a strict Cordis `Proxy` before `uiWorkspace` is provided and `AskOptions` renders more than three options
- **THEN** activation succeeds without throwing `cannot get property "uiWorkspace" without inject`, and the fold toggle renders with `aria-expanded: false` (and `aria-expanded: true` when expanded)

# Delta for platform/host-boundary

## ADDED Requirements

### Requirement: The host half provides the zero-dependency ctx.bizsim Cordis service

When mounted, the BizSim host entry SHALL provide a `bizsim` service on the Cordis host context via `ctx.provide('bizsim', service)` exposing registered simulation method lookup, case method resolution, deterministic closed-formula evaluation, read-only case calculation delegation, and read-only gate checks, automatically withdrawing the service when the plugin fiber disposes, without adding runtime npm dependencies or altering the strict `{ name, Config, apply }` host export shape.

#### Scenario: Host plugin provides ctx.bizsim and cleans up on dispose

- **WHEN** `bizsim-host` activates on a real Cordis Context and later its plugin fiber disposes
- **THEN** `ctx.get('bizsim')` resolves registered methods and computes closed formulas while active, `fiber.dispose()` withdraws the service cleanly, and strict named exports `{ name, Config, apply }` remain unchanged

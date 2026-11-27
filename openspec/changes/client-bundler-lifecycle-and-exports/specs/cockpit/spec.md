## ADDED Requirements

### Requirement: Disposing the client plugin fiber resets module caches and the client bundle exports only apply and inject

`apply(ctx)` in `packages/bizsim-pack/src/client/registration.mjs` SHALL register a `ctx.effect` disposer that calls `resetStore()` and `resetSettings()` when the client plugin fiber is disposed, and `createClient(react, primitives)` (as well as the generated `client/client.js` loader factory) SHALL return only `{ apply, inject }`.

#### Scenario: Disposing client effects clears projection and run-settings caches and narrows exports

- **WHEN** the client plugin activates via `apply(ctx)`, populates projection and run-settings caches, and runs its registered `ctx.effect` disposers
- **THEN** `store`, `passiveBySession`, `autoOpenedSessions`, and `settingsCache` are cleared, and `Object.keys(createClient(react)).sort()` equals `['apply', 'inject']`

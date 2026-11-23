# Design

## Context

`SettingsTab` checked `!workspace`, `view.loading && !settings`, and `view.error`, assuming `settings` was non-null in the `else` branch; however `/bizsim/run-settings` responses missing `settings` yield `{ loading: false, error: null, settings: null }`. `ProcessTab` already guarded `p && p.readiness && p.readiness.state` for the header readiness tag at line 24, but omitted `p.readiness &&` in the body branch at line 44.

## Goals / Non-Goals

- Goals: add `!settings` branch in `SettingsTab` rendering an error `p.bsim-state--error` using existing bilingual key `settings.entryUnread`, add `p.readiness &&` guard in `ProcessTab`, and rebuild `client.js` bundle.
- Non-Goals: no new copy keys or layout redesign.

## Decisions

- Reuse `tr(t, 'settings.entryUnread', tr(t, 'settings.entry'))` so zero new i18n keys need translation and `cockpit-client.spec.mjs` copy parity remains valid.
- Guard `p.readiness && p.readiness.state === 'not_ready' && !d` at `process.mjs:44`.

## Alternatives

- `none: explicit falsy guards match the surrounding branches`.

## Risks / Trade-offs

- Zero risk for normal non-null payloads; bundle must be rebuilt with `pnpm build:client`.

## Migration Plan

- Rebuild `packages/bizsim-pack/src/client/client.js` with `pnpm build:client`.

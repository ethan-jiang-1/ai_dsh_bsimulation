# Design

## Context

Cordis wraps associated parent services (`remote`) in a traceable Proxy (`vendor/dsh/vendor/cordis/src/utils.ts:180-182`). Accessing a child service property (`remote.agentPresets` or `remote.workspaceFiles`) delegates to `Reflect.get(ctx, 'remote.<child>')`, which throws `Error: cannot get property "remote.<child>" without inject` unless the reading fiber explicitly injects `'remote.<child>'`. Reading `ctx.get('remote.<child>')` resolves via `ctx.reflect._getImpl(...)` without throwing, and `ctx.inject(['remote.<child>'], fn)` activates once the child service is active with full inject authorization.

## Goals / Non-Goals

- Goal: Eliminate `without inject` crashes in `<QuickstartDock>` and sweep sibling `remote.workspaceFiles` in `enhancements.mjs` while preserving minimal-host degradation.
- Goal: Fail `pnpm test:client:whole` on any `SlotErrorBoundary` / `without inject` console error and equip in-process `spec` tests with `guardCordisCtx`.
- Non-Goal: Requiring `remote.agentPresets` or `remote.workspaceFiles` in top-level `registration.mjs#inject` (would park the plugin on minimal hosts).

## Decisions

- `registration.mjs` resolves `ctx.get('remote.agentPresets')` directly and wraps `{ agentPresets }` instead of passing the `remote` proxy.
- `enhancements.mjs` splits optional remote hooks into `ctx.inject(['remote'])` (`connection/reset`), `ctx.inject(['remote.agentPresets'])` (`setOptionalRemote`), and `ctx.inject(['remote', 'remote.workspaceFiles'])` (`watchWorkspaceFiles`).
- `tests/helpers/client-hooks.mjs` exports `guardCordisCtx` so fast `spec` tests mirror real Cordis `without inject` enforcement.

## Alternatives

- Adding `'remote.agentPresets'` to top-level `export const inject`: rejected because minimal hosts without `agentPresets` would leave the entire BizSim client parked in `PENDING`.
- Wrapping `quickstart.mjs` in `try/catch` around `remote.agentPresets`: rejected because swallowing `without inject` hides contract violations and leaves `enhancements.mjs` broken.

## Risks / Trade-offs

- Plain mock hosts in legacy contract tests pass `remote: { workspaceFiles: ... }` without registering `'remote.workspaceFiles'` as a separate key; `watchWorkspaceFiles` retains `workspaceFiles || (remote && remote.workspaceFiles)` fallback once inside the `['remote', 'remote.workspaceFiles']` scope, preserving backward compatibility while remaining strict under Cordis.

## Migration Plan

Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`. No runtime data migration required.

# Design

## Context

- Checked rejected: `R-001`, `R-002`, `R-003`, `R-004`, `R-006`, `R-008`, `R-019`, `R-023`, `R-024`, `R-028`, `R-032`, `R-033`, `R-037`, `R-038`, `R-041`, `R-043`
- Touched DSH plugin planes: deterministic software plane (`state.ts` v12, `shared/methods/`, `lib/methods/`, `host/bizsim-service.ts`, `client/decision/studio-labs.tsx`). Model-visible prompts and typed tools remain untouched until Waves 3–4.
- Verified platform facts from `vendor/dsh/docs/cordis-api/context.md`: Cordis `ctx.provide('bizsim', service)` registers a service scoped to the current plugin fiber and automatically withdraws it when the fiber unloads, with zero extra package dependencies.

## Goals / Non-Goals

- Goals:
  - Decouple simulation calculation, scenario/structure gating, explain metadata, and Cockpit Studio rendering into a three-layer isomorphic `SimulationMethod` registry, migrating `what-if` as Method #1 (`default`).
  - Upgrade `RUN_SCHEMA_VERSION` from `11` to `12` with explicit `simulation: { method, method_version }` on new cases and fail-closed validation on unknown/invalid declarations while reading `v7..v11` runs as `{ method: 'what-if', method_version: 1 }` without writing or auto-migrating (`R-028`).
  - Expose `ctx.bizsim` (`listMethods`, `getMethod`, `resolveCaseMethod`, `computeMetric`, `runCaseCalc`, `checkCase`, `explainMethod`) via `ctx.provide('bizsim', service)` on `packages/bizsim-pack/src/index.ts` with clean dispose and unchanged `{ name, Config, apply }` exports (`R-008`).
  - Derive the `## Simulation Methods` section of `docs/reference/extension-catalog.generated.md` from the live registry.
- Non-Goals:
  - Shipping `multi-period-cashflow` method implementation or Lead skill (Wave 3).
  - Registering model-facing DSH Typed Tools (`bizsim_calc`, `bizsim_state`, `bizsim_check`) (Wave 4).
  - Altering `vendor/dsh/` (`R-001`), adding runtime npm dependencies (`R-003`), or allowing host services to mutate `state.json` directly (`R-019`).

## Decisions

1. **Three-Layer Isomorphic Method Registry (`shared/methods/` + `lib/methods/` + `client/decision/studio-labs.tsx`)**:
   - `packages/bizsim-pack/src/shared/methods/{types,what-if,registry}.ts` holds zero-Node metadata, default constants, declaration normalization (`resolveSimulationDeclaration`), and duplicate/unknown fail-closed checks shared identically by `tsconfig.host.json` and `tsconfig.client.json`.
   - `packages/bizsim-pack/src/lib/methods/{types,what-if,registry}.ts` owns filesystem/case execution (`runCalc`, `checkScenario`, `requiredScenarioFiles`, `buildStudioModel`, `explain`), cross-checking version parity with `getSharedSimulationMethod(id)`. Moving `what-if`'s scenario checker and studio model builder into `lib/methods/what-if.ts` eliminates any cycle between `gates/scenario.ts`, `cockpit/studio.ts`, and `lib/methods/registry.ts`.
   - `packages/bizsim-pack/src/client/decision/studio-labs.tsx` keeps `STUDIO_LABS` inside Layer-1 `decision/` alongside `decision-studio.tsx` (which re-exports `WhatIfLab`, `STUDIO_LABS`, and `resolveStudioLab`), preserving zero cross-domain edges in `verify-client-domain-graph`.
2. **`state.json` v12 with Strict `R-028` Read-Only Compat**:
   - `newState` stamps `run_schema_version: 12` and `simulation: { method, method_version }`.
   - `simulationMethodOf(state)` resolves absent `simulation` on `v7..v11` runs cleanly to `{ method: 'what-if', method_version: 1 }` in memory without writing to disk.
   - `validateState` rejects tampered `simulation` objects naming unregistered methods or invalid versions (`fail-closed`).
   - `bsim init --method <id>` validates registered method IDs before creating `runs/`.
3. **Zero-Dep `ctx.provide('bizsim', service)` in `host/bizsim-service.ts`**:
   - `installBizSimService(ctx)` registers `createBizSimHostService()` through Cordis `ctx.provide('bizsim', service)` if `typeof ctx.provide === 'function'`. `runCaseCalc` defaults `write: false` so read-only host callers never mutate `scenarios/model.json` accidentally, and `state.json` remains written exclusively by `bsim` CLI (`R-019`).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Unchanged read-only case metadata | Unchanged executive brief rendering | Dispatches `STUDIO_LABS[studio.method]` defaulting to `WhatIfLab` for `what-if` and omitted legacy `method`; returns null cleanly on empty/unknown drivers | Unchanged read-only process tab | Unchanged draft-only `Ask` button inside `WhatIfLab` |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/cordis` + `@deepseek-ai/dsh-client-ui-primitives` | `CordisContext.prototype.provide`, `Plugin` fiber dispose, `DshButton`, `DshHoverCardGroup` | `ctx.provide('bizsim', service)` exposes `ctx.get('bizsim')` while active and withdraws automatically on `fiber.dispose()`; `decision-studio.tsx` stays isolated inside Layer-1 `decision/` |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Putting shared registry + Node calc in one directory under `src/lib/`: rejected because `tsconfig.client.json` forbids importing `src/lib/` from the browser bundle and `checks/gates/pack.ts` pins compiled outputs.
- Adding `@deepseek-ai/cordis` to runtime `dependencies` or adding helper exports to `src/index.ts`: rejected by `R-003` and `R-008` (`tests/contracts/host-exports.spec.ts` asserts exact `{ name, Config, apply }`).
- Auto-migrating `v7..v11` `state.json` files on read to inject `simulation`: rejected by `R-028` and `R-019` (`check` / `readState` must stay strictly read-only).
- Promote to openspec/rejected/: no (existing `R-003`, `R-008`, `R-019`, `R-028`, `R-043` already own every rejected route)

## Risks / Trade-offs

- Bumping `RUN_SCHEMA_VERSION` from `11` to `12` touches recorded session oracle fixtures (`snapshots/session/lead-bsim-init/workspace.expected/`), `openspec/changes/archive/STATUS.md`, and tests asserting schema `11`; updating them atomically in this diff keeps `snapshot-scenarios.e2e.ts`, `openspec:check`, and `spec-trace.spec.ts` green.
- Moving `checkScenario` and `readModel` helpers into `src/lib/methods/what-if.ts` must preserve exact error messages expected by existing unit and mutant suites.

## Migration Plan

1. Add `src/shared/methods/`, `src/lib/methods/`, `src/host/bizsim-service.ts`, and `src/client/decision/studio-labs.tsx`.
2. Update `state.ts`, `init.ts`, `scripts/bsim/commands/{calc,lifecycle}.ts`, `gates/{scenario,structure}.ts`, `cockpit/studio.ts`, and `index.ts`.
3. Update `tools/build/extension-catalog.ts`, `snapshots/`, docs, module maps, `spec-trace.md`, coverage baseline, and tests; verify all lanes green.

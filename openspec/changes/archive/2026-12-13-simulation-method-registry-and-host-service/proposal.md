# Proposal: simulation-method-registry-and-host-service

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Case simulation currently assumes one implicit `what-if` model across `bsim calc`, scenario and structure gates, and Studio projection, while `state.json` (v11) records no explicit simulation method or version and the Cordis host entry registers hooks and HTTP routes without providing a reusable host service seam. Establishing a three-layer isomorphic `SimulationMethod` registry (shared pure contract, Node gate/calc/studio runtime, and Cockpit `STUDIO_LABS`), bumping `RUN_SCHEMA_VERSION` to `12` with optional `simulation: { method, method_version }` and read-only `v7..v11` compatibility, and exposing zero-dependency `ctx.provide('bizsim', service)` gives Wave 3 new simulation methods and Wave 4 typed host tools one stable, extensible architecture while keeping `what-if` 100% backward compatible.

## 可观察断言

- 入口: `bsim init --workspace <ws> --bp <bp> --type quick_review [--method what-if]`, `bsim calc <runDir>`, `bsim check <runDir> --gate all`, Cockpit Decision Studio, and Cordis host plugin activation (`apply`)
- 看到: Newly initialized runs declare `run_schema_version: 12` and `simulation: { method: "what-if", method_version: 1 }`; `bsim calc`, `scenario`/`structure` gates, Studio projection, and `STUDIO_LABS` dispatch through the three-layer `what-if` method registration; `apply(ctx)` provides `ctx.bizsim` and cleans it up on fiber dispose; `docs/reference/extension-catalog.generated.md` renders registered methods dynamically; legacy `v7..v11` runs lacking `simulation` still compute and pass gates read-only without state mutation.
- 反例: Passing an unknown `--method` to `bsim init`, tampering `state.json` `simulation.method`, registering a duplicate method ID, leaking extra runtime exports from `packages/bizsim-pack/src/index.ts`, or drifting `docs/reference/extension-catalog.generated.md` each fail closed immediately.

## What Changes

- Add shared pure method types, `what-if` descriptor, and fail-closed registry under `packages/bizsim-pack/src/shared/methods/`.
- Add Node method contract, `what-if` calc/scenario/studio/explain implementation, and fail-closed registry under `packages/bizsim-pack/src/lib/methods/`, dispatching `bsim calc`, `checkScenario`, `checkStructure`, and `buildStudioDetail` by resolved case method.
- Add `STUDIO_LABS` registry in `packages/bizsim-pack/src/client/decision/studio-labs.tsx` inside Layer-1 `decision/` and propagate `studio.method` through `StudioDetail` / `StudioData`.
- Bump `RUN_SCHEMA_VERSION` to `12` in `packages/bizsim-pack/src/lib/state.ts`, add validated `simulation?: { method, method_version }` plus `simulationMethodOf` / `assertSimulationMethod` helpers with read-only fallback for `v7..v11` runs (`R-028`), wire optional `--method` on `bsim init`, and update pinned `v11` touchpoints (`snapshots/`, `openspec/changes/archive/STATUS.md`, canonical docs, and schema tests).
- Add zero-dependency `packages/bizsim-pack/src/host/bizsim-service.ts` providing `ctx.provide('bizsim', service)` from `packages/bizsim-pack/src/index.ts` with clean dispose lifecycle and zero changes to strict `{ name, Config, apply }` host exports (`R-008`).
- Wire `tools/build/extension-catalog.ts` `## Simulation Methods` to read live registered methods dynamically and regenerate `docs/reference/extension-catalog.generated.md`.
- 明确不做：不落地 `multi-period-cashflow` 新方法正文（留待 Wave 3），不向模型暴露 DSH Typed Tools（留待 Wave 4），不破坏 `bsim` 作为 `state.json` 唯一写者（`R-019`）与 HITL/PEV 人审门控（`R-023`），绝不修改 `vendor/dsh/`（`R-001`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: Upgrade current `run_schema_version` to `v12`, add isomorphic `SimulationMethod` registry contract and fail-closed `state.simulation` method dispatch with read-only `v7..v11` fallback.
- `platform/host-boundary`: Provide zero-dependency `ctx.bizsim` Cordis host service with clean dispose cleanup while keeping strict `{ name, Config, apply }` exports unchanged.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/methods/`, `packages/bizsim-pack/src/lib/{state,init,check}.ts`, `packages/bizsim-pack/src/lib/gates/{scenario,structure}.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/decision/{studio-labs,decision-studio}.tsx`, `packages/bizsim-pack/scripts/bsim/commands/{calc,lifecycle}.ts`, `tools/build/extension-catalog.ts`, `docs/`, `openspec/`, `snapshots/`, `tests/`
- Compatibility: Zero third-party runtime dependencies (`R-003`), strict `{ name, Config, apply }` host exports (`R-008`), read-only `v7..v11` case compatibility with no automatic migration (`R-028`), and strict client Layer-0/1/2 DAG compliance.
- Acceptance: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm catalog:check`, `pnpm test:docs`, `pnpm test`, `pnpm test:client:whole`, `pnpm verify --strict-warnings`, and `pnpm openspec:check` all PASS with `vendor/dsh/` clean.

## Decomposition

- source_issue: `2026-12-13-simulation-method-registry-and-host-service`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One protected change atomically establishes the three-layer `SimulationMethod` registry, `state.json` v12 method declaration, and zero-dependency `ctx.bizsim` host service with `what-if` wrapped as Method 1.
- not_split_because: The method interface, `state.json` method declaration, and `ctx.bizsim` service boundary share one atomic contract; splitting would ship an unconsumed registry or untyped state field.
- landing_order: Wave 2 of 4 (protected prerequisite for Waves 3 and 4)

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/methods/`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`
- seam: state
- bounded question: How to introduce an extensible three-layer `SimulationMethod` registry, explicit `state.json` v12 method declaration, and zero-dependency `ctx.provide('bizsim', service)` seam without breaking `v7..v11` cases, client domain layering, or Cordis host export/package gates?
- adjacent contracts: `run/gates`, `run/lifecycle`, `platform/host-boundary`, `cockpit/projection`, `cockpit/ui`
- evidence seam: `pnpm build:pack && pnpm typecheck && pnpm test && pnpm test:client:whole && pnpm verify --strict-warnings`
- not in scope: Implementing `multi-period-cashflow` (Wave 3), registering model-facing DSH Typed Tools (Wave 4), or modifying `vendor/dsh/` (`R-001`)
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/testing.md`, `CHARTER.md`

## Approval

- approver: human: user
- date: 2026-12-13
- decision: approved
- conditions: Keep `vendor/dsh/` untouched (`R-001`), zero new runtime npm dependencies (`R-003`), strict named `{ name, Config, apply }` host exports (`R-008`), read-only `v7..v11` backward compatibility with no auto-migration (`R-028`), single `state.json` writer (`R-019`), and all repository gates green.
- rejected_impact: R-001, R-003, R-008, R-019, R-028, R-032, R-033, R-037, R-038, R-041, R-043

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/shared/methods/registry.ts` & `packages/bizsim-pack/src/lib/state.ts` & `packages/bizsim-pack/src/host/bizsim-service.ts`
- discovery entry: `pnpm build:pack && pnpm verify --strict-warnings`
- earliest capture layer: `tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/host-exports.spec.ts`, and `tests/contracts/cockpit-studio.spec.ts`

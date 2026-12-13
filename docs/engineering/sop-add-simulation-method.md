# SOP: Add a Business Simulation Method

> Read when: you are adding a new business simulation method (beyond single-point What-If) across shared math, product gates, Cockpit UI, and Lead skills.

Any simulation paradigm beyond deterministic point-in-time What-If must preserve BizSim's immutable governance kernel while cleanly separating browser-safe computation, Node gates, and read-only Cockpit rendering.

## 1. Use the Three-Layer Isomorphic Structure

Place new method artifacts strictly across the three compilation layers:

1. **Shared pure kernel (`packages/bizsim-pack/src/shared/methods/<method-id>.ts` + `registry.ts`)**:
   - Zero `node:*` imports (compiled by both `tsconfig.host.json` and `tsconfig.client.json`).
   - Registers a `SharedSimulationMethod` descriptor (`registerSharedSimulationMethod`) defining method ID, version, unit/period invariants ([R-033](../../openspec/rejected/artifacts.md#r-033)), deterministic computation, and derived metric IDs bindable by `DECISION.json#crux[].formula_ref`.
2. **Node gate, CLI & host service (`packages/bizsim-pack/src/lib/methods/<method-id>.ts` + `registry.ts` + `host/bizsim-service.ts`)**:
   - Registers a `NodeSimulationMethod` (`registerNodeSimulationMethod`) implementing method-specific `bsim calc`, `bsim check --gate scenario`, required files for `structure`, `explain`, and read-only Studio projection (`STUDIO_DETAIL`), selectable at creation via `bsim init --method <id>` (`state.json` v12 `simulation` field).
   - Host entry `packages/bizsim-pack/src/index.ts` automatically surfaces registered methods through `ctx.provide('bizsim', service)`; never weakens single-writer `state.json` ownership ([R-019](../../openspec/rejected/run.md#r-019)) or auto-migrates legacy cases ([R-028](../../openspec/rejected/run.md#r-028)).
3. **Cockpit Studio Lab (`packages/bizsim-pack/src/client/decision/<method-lab>.tsx` + `studio-labs.tsx`)**:
   - Read-only visualization registered in `STUDIO_LABS` inside Layer-1 `decision/` and rendered through `packages/bizsim-pack/src/client/registration.tsx` (strictly honoring `verify-client-domain-graph`, [R-037](../../openspec/rejected/cockpit.md#r-037), [R-038](../../openspec/rejected/cockpit.md#r-038), [R-042](../../openspec/rejected/cockpit.md#r-042)).
   - Ship `zh` and `en` dictionary strings together in `dictionaries-zh.ts` and `dictionaries-en.ts`.

## 2. Kernel & Skill Boundaries

- **Do not contaminate `BASIS.md`**: qualitative and numeric inputs stay in Basis; formulas, trajectories, and parameter sweeps live in the method's scenario artifact ([R-032](../../openspec/rejected/artifacts.md#r-032)).
- **Teach Lead on demand**: author an on-demand Lead skill under `packages/bizsim-pack/presets/lead/skills/` and stay under `R-015` resident byte ceilings.
- **No probabilistic engine without `T-003`**: deterministic methods land directly; stochastic sampling requires resolving trigger `T-003` (`openspec/triggers.md`).

## 3. Registration, Code Maps & Verification

1. Register any new source modules in `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, and `checks/quality/coverage-baseline.json`.
2. Rebuild bundles and regenerate live catalogs/snapshots:
   ```sh
   pnpm build:pack
   pnpm catalog:gen
   pnpm surface:record
   ```
3. Run the full verification ladder before proposing closeout:
   ```sh
   pnpm typecheck
   pnpm test
   pnpm test:client:whole
   pnpm verify --strict-warnings
   ```

## See also

- [Customization architecture](customization-architecture.md)
- [SOP: Add a Closed Formula or Product Run Gate](sop-add-formula-or-gate.md)
- [Extension catalog](../reference/extension-catalog.generated.md)
- [Testing](testing.md) · [Cockpit architecture](../architecture/cockpit.md)

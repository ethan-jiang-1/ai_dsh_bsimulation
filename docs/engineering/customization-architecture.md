# Customization Architecture — Immutable Kernel vs Orthogonal Surfaces

> Read when: you are a fresh coding agent or maintainer extending BizSim with a new industry profile, closed formula, product gate, simulation method, or Cockpit view.

BizSim evolves **in-repo on top of DSH**: the governance spine is fixed, while business-simulation content expands across five orthogonal customization surfaces inside `packages/bizsim-pack/`.

## Immutable Governance Kernel vs Five Customization Surfaces

Never weaken the governance kernel when adding domain depth. Extend through the declared owner seam for each axis:

| Surface | Owns what changes | Single authoritative home | Compile / DAG / gate constraints |
|---|---|---|---|
| **1. Industry skills & scaffold** | Domain checklists, run templates, role workflows, bilingual terminology | `packages/bizsim-pack/presets/<role>/skills/` · `packages/bizsim-pack/scaffold/` | Preset byte budgets ([R-015](../../openspec/rejected/agent.md#r-015)), worker tool isolation ([R-014](../../openspec/rejected/agent.md#r-014)), English structural headings ([R-018](../../openspec/rejected/agent.md#r-018)), no formulas in `BASIS.md` ([R-032](../../openspec/rejected/artifacts.md#r-032)) |
| **2. Closed formulas & unit rules** | Named deterministic `calc.*` equations, domains, unit pins, English fallback labels | `packages/bizsim-pack/src/shared/what-if.ts` | Zero `node:*` imports; shared by `calc.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`; strict unit checks ([R-033](../../openspec/rejected/artifacts.md#r-033)) |
| **3. Product run gates** | Phase-gated artifact validation in `bsim check` | `packages/bizsim-pack/src/lib/check.ts` + `packages/bizsim-pack/src/lib/gates/` | Single-writer `state.json` ([R-019](../../openspec/rejected/run.md#r-019)), read-only lock-free `check` ([R-026](../../openspec/rejected/run.md#r-026)), no ad-hoc table regex ([R-024](../../openspec/rejected/run.md#r-024)) |
| **4. Simulation methods** | Beyond-What-If calculation engines, projections, and Decision Studio labs | `packages/bizsim-pack/src/shared/methods/registry.ts` + `packages/bizsim-pack/src/lib/methods/registry.ts` + `packages/bizsim-pack/src/client/decision/studio-labs.tsx` + `packages/bizsim-pack/src/host/bizsim-service.ts` | Three-layer isomorphic split + `state.json` v12 `simulation` declaration; read-only compat for legacy `state.json` ([R-028](../../openspec/rejected/run.md#r-028)); brief binds via `DECISION.json` ([R-034](../../openspec/rejected/artifacts.md#r-034)) |
| **5. Cockpit UI & projections** | Read-only case views, Decision Studio panels, localized copy | `packages/bizsim-pack/src/cockpit/` + `packages/bizsim-pack/src/client/` | Strict client L0→L1→L2 DAG; zero browser writes or scans ([R-037](../../openspec/rejected/cockpit.md#r-037)); token CSS & bilingual copy ([R-042](../../openspec/rejected/cockpit.md#r-042)) |

Non-negotiable kernel invariants across every surface:
- `vendor/dsh/` is strictly read-only ([R-001](../../openspec/rejected/platform.md#r-001)); never add third-party runtime npm deps to the pack ([R-003](../../openspec/rejected/platform.md#r-003)).
- `packages/bizsim-pack/src/index.ts` exports only named `{ name, Config, apply }` with zero default export ([R-008](../../openspec/rejected/platform.md#r-008)).
- Human decision gates (H0 / Basis / H1 / H2) and independent PEV remain mandatory ([R-017](../../openspec/rejected/agent.md#r-017), [R-023](../../openspec/rejected/run.md#r-023)).

## Three-Layer Isomorphic Seam (Host / Shared / Client)

TypeScript project boundaries and repository gates enforce a strict three-layer split:

```text
packages/bizsim-pack/
  src/shared/         ← Layer A (Isomorphic): zero node:* imports; compiled by host AND client tsconfigs
  src/lib/ & cockpit/ ← Layer B (Node Host/CLI): compiled by tsconfig.host.json -> lib/index.js & lib/bsim-cli.js
  src/client/         ← Layer C (Browser ESM): L0 contract/ -> L1 domains/ -> L2 registration.tsx -> lib/client.js
```

1. **Why shared code lives in `src/shared/`**: `packages/bizsim-pack/tsconfig.client.json` compiles only `src/client/**` and `src/shared/**`, while `packages/bizsim-pack/tsconfig.host.json` excludes `src/client/**`. Putting deterministic math/schemas in `src/shared/` avoids dual definitions without violating compiler roots.
2. **Client DAG (`verify-client-domain-graph`)**: `src/client/` domains (L1) may import `src/client/contract/` (L0) and `src/shared/`, never each other; only `src/client/registration.tsx` / `src/client/index.ts` (L2) composes L1 domains.
3. **Pack output closure (`checks/gates/pack.ts`)**: `packages/bizsim-pack/lib/` may emit only `index.js`, `bsim-cli.js`, `client.js`, and `types/**/*.d.ts`. New modules are bundled into those entrypoints, never added as extra root JS bundles.

## Gate & Repo Landmines for Fresh Agents

- **No tracked `.agents/` files**: `checks/gates/hygiene.ts` blocks `.agents/` and `.pi/` in Git; developer workflows live in `docs/engineering/` and `openspec/methods/`, while agent-loaded runtime skills live under `packages/bizsim-pack/presets/<role>/skills/`.
- **No experimental DSH packages**: `checks/gates/host-boundary.ts` and `checks/gates/pack.ts` forbid importing `vendor/dsh/packages/experimental/<pkg>`.
- **Directory maps and censuses are gated**: keep `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, and `tests/contracts/README.md` synchronized (`doc-maps` and `doc-structure.spec.ts`).
- **Keep generated ledgers in sync**: run `pnpm surface:record` after preset/skill edits and `pnpm catalog:gen` after changing extension inventory; the `extension-catalog` contract suite fails on drift in CI (run `pnpm catalog:check` locally).
- **Single decision authority**: do not revive a `docs/` decision ledger or `notes/` layer ([R-047](../../openspec/rejected/repo.md#r-047)). Record change rationale in `openspec/changes/<id>/design.md`.

## Task SOPs

- [SOP: Add an Industry Profile, Role Skill, or Scaffold](sop-add-industry-profile.md)
- [SOP: Add a Closed Formula or Product Run Gate](sop-add-formula-or-gate.md)
- [SOP: Add a Business Simulation Method](sop-add-simulation-method.md)
- Live source-generated inventory: [extension-catalog.generated.md](../reference/extension-catalog.generated.md)

## See also

- [Plugin authoring](plugin-authoring.md) — bundle patch rows, preset isolation, tarball installs
- [Surfaces](surfaces.md) — judge (`checks/`), show (`probes/`), operate (`tools/`)
- [Testing](testing.md) & [Dev loop](dev-loop.md) — test lanes, red-first proofs, OpenSpec closeout
- [Documentation index](../README.md) · [CONTEXT-MAP](../../CONTEXT-MAP.md)

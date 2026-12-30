# Design

## Context

- Plane: both (deterministic software registry/projection/UI plane + `sim-engines`/`simulate`/`start` model-visible skill text).
- Checked rejected: `R-032` (causal DAG grounded in deterministic engine), `R-033` (strict dimensional units, zero silent rescaling), `R-037` (read-only sandbox), `R-042` (pure `--dsw-*` tokens, zero `#hex`), `R-045` (zero approval cards), `R-064` (Option B single core `what-if` v2 engine, retire vertical SMB calculators).
- Anti-drift policy: `openspec/policies/exploratory-bp-simulation.md` + `CHARTER.md` §18.

## Goals / Non-Goals

- Goals:
  - Achieve strict 1:1:1 parity across `SharedMethodRegistry`, `NodeMethodRegistry`, and `STUDIO_LABS` containing only `what-if` v2 (`bizsim-causal-what-if/2`).
  - Ship strictly the 3 clean exploratory BP flagship specimens (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`).
  - Remove the 5-engine selector, `formulaCount` badges, and root `settings.section` (`bizsim-engines`), restoring clean V10 Settings.
  - Extend V10 `GuidePage` with one pure `--dsw-*` SVG causal flow diagram, 3 live exploratory BP showcase tabs with dynamic copy, and 3 lightweight usage tip cards.
  - Keep `checks/mutants/baseline.json` at 99/99 killed by replacing `M91..M93` (deleted legacy files) with 3 live causal/wire mutants.
  - Verify light/dark 390px/1280px via `probe:ui-sweep` and report `probe:trajectory` honestly (`BLOCKED` if uncredentialed).
- Non-Goals:
  - Do NOT edit `vendor/dsh/`, `preset.patch.yml`, `basis/SKILL.md`, `src/shared/what-if.ts`, `tool-views.tsx`, or `checks/quality/coverage-baseline.json`.
  - Do NOT rebuild `Cases`, `Quickstart`, `Process`, or `Ambient` shells.

## Decisions

- **Atomic retirement (Option B)**: Delete all 4 non-`what-if` engines, 4 `ENGINE.md` dirs, 4 UI labs, 5 legacy specimens, and 4 legacy tests in one commit so registries, manifests, catalog, pack, and surface stay strictly consistent.
- **Keep `renderStudioLabHeader` shared**: It already lives in `src/client/decision/chart-kit.tsx`; update `studio-labs.tsx` to import directly from `./chart-kit.tsx` before deleting `cashflow-lab.tsx`.
- **Graceful `run-settings.ts` read degradation**: `allowedSimulationMethodSettings()` shrinks to `['auto', 'what-if']`. On read, any retired `simulation_method` value persisted in older workspaces normalizes cleanly to `'auto'`; on POST, unknown methods continue to be rejected `400`.
- **Offline-safe `GuidePage` showcase**: Seed 3 fallback descriptors matching `bp-chain-expansion`, `bp-ai-saas-launch`, and `bp-hardtech-mfg` merged with live `catalog.specimens` so `GuidePage` renders dynamic zero-cafe tabs root-safely even when `fetch` is unavailable.
- **Mutant continuity without relaxation**: Replace `M91..M93` in-place targeting `what-if-causal-node.ts`, `wire.ts`, and `what-if-causal.ts` so `total === 99`, `killed === 99`, `survivors: []`.

## Alternatives

- Keep legacy engines hidden behind a feature flag — rejected per user Option B decision and `R-064` (retaining dead code creates noise, maintenance drift, and broken mental models).
- Shrink mutant total from 99 to 96 — rejected because `checks/quality/baseline-guard.ts` enforces non-decreasing mutant totals; replacing `M91..M93` with 3 live causal/wire mutants strengthens protection while staying strictly at 99/99.
- Rebuild `GuidePage` from scratch — rejected per user directive to extend V10 without tearing it down.
- Promote to openspec/rejected/: no (reuses existing Active R-032, R-033, R-037, R-042, R-045, R-064)

## Risks / Trade-offs

- Broad test churn across ~25 suites referencing retired engine/specimen names — mitigated by deterministic grep verification across `packages/bizsim-pack/{src,presets,specimens}/` and `tests/`.
- `checks/quality/coverage-baseline.json` still retains historic entries for deleted `multi-period-cashflow.ts` — left untouched because `baseline-guard.ts` prohibits removing ledger entries and CI disables coverage gate (`R-053`).
- `probe:trajectory` requires valid live model credentials — if absent locally, honestly mark `BLOCKED` without claiming model behavior.

## Migration Plan

Existing v1 `what-if` runs stay readable; old `_run-settings.json` files carrying retired `simulation_method` values degrade cleanly to `'auto'` on read; `projection-wire-snapshot.json` stays byte-identical.

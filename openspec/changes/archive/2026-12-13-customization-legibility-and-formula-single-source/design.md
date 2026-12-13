# Design

## Context

- Touched planes: both (`deterministic software plane` via `packages/bizsim-pack/src/shared/what-if.ts` convergence and `tools/build/extension-catalog.ts`; `model-visible agent plane` / developer onboarding surface via `docs/engineering/` and `docs/reference/`).
- Checked rejected: R-001, R-002, R-003, R-015, R-018, R-032, R-033, R-047, R-048, R-049, R-051, R-056

## Goals / Non-Goals

- Goals:
  - Eliminate the dual definition of `SHARED_FORMULAS` / `FORMULAS`, `SHARED_DOMAIN_CHECKS` / `DOMAIN_CHECKS`, and `DEFAULT_METRIC_LABELS` across `src/shared/what-if.ts`, `src/lib/calc.ts`, `src/cockpit/studio.ts`, and `src/client/contract/what-if-calc.ts`.
  - Provide Fresh Coding Agents with a single customization architecture map and 3 task-oriented SOPs under `docs/engineering/`, reachable in 2 hops from `CONTEXT-MAP.md` and `docs/README.md`.
  - Provide a deterministic source-generated catalog (`docs/reference/extension-catalog.generated.md`) built by `tools/build/extension-catalog.ts` (`pnpm catalog:gen` / `pnpm catalog:check`) and verified in `tests/contracts/extension-catalog.spec.ts`.
- Non-Goals:
  - No `state.json` schema bump or `SimulationMethod` registry (Wave 2).
  - No `multi-period-cashflow` simulation method (Wave 3) or DSH Typed Tools (Wave 4).
  - No tracked `.agents/` files or parallel decision ledger (`R-047`).

## Decisions

1. **Single-source formula & label registry in `packages/bizsim-pack/src/shared/what-if.ts`**:
   - Export `SHARED_METRIC_LABELS` alongside `SHARED_FORMULAS`, `SHARED_DOMAIN_CHECKS`, `DRIVER_DOMAIN_RULES`, and `formulaUnitError`.
   - `packages/bizsim-pack/src/lib/calc.ts` re-exports `export const FORMULAS: Readonly<Record<string, FormulaEntry>> = SHARED_FORMULAS` (so external consumers keep exact API identity) and calls `SHARED_DOMAIN_CHECKS` directly; `studio.ts` and `what-if-calc.ts` import `SHARED_METRIC_LABELS`.
2. **Developer legibility docs in `docs/engineering/` + generated inventory in `docs/reference/`**:
   - `checks/gates/hygiene.ts` blocks tracked `.agents/`; keeping customization guides in `docs/engineering/` and auto-generated inventory in `docs/reference/` aligns with `R-047`, `R-018`, `R-051` (`tools/build/` = operate generator, `docs/reference/` = lookup ledger), and `doc-structure.spec.ts` (`> Read when:` + `## See also`).
3. **Zero-duplicate AST/source extraction for `tools/build/extension-catalog.ts`**:
   - Reads `SHARED_FORMULAS`/`SHARED_METRIC_LABELS` directly from `src/shared/what-if.ts`, `GATES` directly from `src/lib/check.ts`, `COMMANDS` directly from `scripts/bsim/cli-main.ts`, role patches + skills from `packages/bizsim-pack/presets/`, and client slot registrations from `packages/bizsim-pack/src/client/registration.tsx` + `src/client/expert/tool-views.tsx` + `src/client/contract/enhancements.tsx`.

## Alternatives

- Tracked `.agents/skills/` for Fresh Coding Agent customization instructions: rejected because `checks/gates/hygiene.ts` explicitly forbids `.agents/` in Git (`LOCAL_DIRS`) and runtime role skills already reside under `packages/bizsim-pack/presets/<role>/skills/`.
- Hand-maintained extension catalog table: rejected because manual lists drift immediately when formulas, gates, or skills change (`R-018` / `R-056`).
- Promote to openspec/rejected/: no (local Wave 1 cleanup and developer legibility docs; existing R-018/R-047/R-056 already cover shadow lists and notes layers)

## Risks / Trade-offs

- Tight coupling between `tools/build/extension-catalog.ts` and TypeScript/client registration patterns: mitigated by importing runtime registries directly for formulas/gates/commands and failing cleanly in `tests/contracts/extension-catalog.spec.ts` whenever source changes without `pnpm catalog:gen`.
- Minor behavioral preservation nuance in `calc.ts`: old `numArg` returned `0` for `undefined`, whereas `what-if.ts` `n` returns `Number.NaN`. In `computeMetric()`, missing params are already rejected before `compute()` is ever called, and `parseStrictNumeric` guarantees finite numeric args, so runtime equivalence holds 100%; unit tests verify all formulas and error branches.

## Migration Plan

none

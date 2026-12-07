# Design

## Context

- Checked rejected: `R-001`, `R-002`, `R-003`, `R-004`, `R-006`, `R-007`, `R-008`, `R-009`, `R-010`, `R-011`, `R-012`, `R-013`, `R-024`, `R-030`, `R-043`, `R-049`, `R-053`, `R-059` (`platform`, `repo`, `cockpit`).
- Change 1 (`ts-03b-pack-lib-distribution-cutover`) is archived (`2026-12-08`), so compiled `lib/{index,bsim-cli,client}.js`, `lib/types/**/*.d.ts`, `verify-node-next-types`, `verify-export-jsdoc`, and bare-Node tarball installation are already active.
- Touches deterministic software plane across `packages/bizsim-pack/src/{lib,host,hitl,cockpit}/` and `scripts/bsim/` (model-visible presets/skills untouched).

## Goals / Non-Goals

- Goals:
  - Migrate all 99 remaining internal `.mjs` modules in `packages/bizsim-pack/` to strict erasable `.ts` (`allowJs: false` on `tsconfig.host.json`).
  - Eliminate all 11 `.jscpd.json` clones inside the pack codebase cleanly.
  - Retire `checks/types/dsh-host-bridge.d.ts` and `checks/types/tsconfig.host-bridge.json`, validating host contracts directly against real `vendor/dsh` `.d.ts` contracts in `tests/contracts/dsh-host-contracts.spec.mjs`.
  - Keep `coverage-baseline.json` (1:1 rename continuity via `baseline-guard.mjs`), `complexity-budget.json`, `no-unknown-casts.baseline.json` (`{}`), and `61/61` mutants non-relaxed.
- Non-Goals:
  - Converting the 2 permanent JS exceptions (`scripts/bsim/cli.mjs` and `scaffold/templates/run/bin/bsim.mjs`) to `.ts`.
  - Converting repo-level `checks/`, `tools/`, `probes/`, `tests/` scripts to `.ts` (scoped to Issue 4).
  - Modifying `vendor/dsh/` (`R-001`).

## Decisions

1. **Bottom-Up 5-Wave Topological Migration**:
   - **Wave 1 (19 acyclic `src/lib/` modules, layers 0–4)**: `value`, `document`, `calc`, `case-tar`, `ingest-zip`, `ingest-pdf`, `setup-record`, `ingest-ooxml`, `md`, `paths`, `read`, `write`, `session-log`, `decisions`, `manual`, `pack-id`, `posture`, `workspace`, `present-receipt` (resolves 4 clones: `document`, `ingest-ooxml`, `ingest-pdf`, `session-log`).
   - **Wave 2 (`src/lib/` cyclic domain core & gates)**: `state`, `navigation`, `compat`, `digest`, `ledger`, `run-question`, `run-settings`, `trace`, `brief-core`, `brief-readiness`, `brief-render`, `brief`, `case-{create,ops,adopt,archive,export}`, `ingest`, `init`, `check`, `pack`, `publish`, `research`, and all 17 `src/lib/gates/*` modules (resolves 3 clones: `gates/authorize`+`review`+`sources`, `trace`).
   - **Wave 3 (`src/host/`, `src/hitl/`, `src/cockpit/`, `trajectory-diagnose`)**: `host/*` (6), `hitl/*` (2), `cockpit/*` (7), `lib/trajectory-diagnose` — reuses `<pack>/src/shared/` DTOs and real `@deepseek-ai/*` types cleanly, resolving 4 clones (`cockpit/process`+`projection`, `cockpit/routes`).
   - **Wave 4 (`scripts/bsim/` 24 modules: `args`, `env`, `profile-patch`, `workspace`, and `commands/*` 20)**: strict CLI argument/flag/workspace typing across all subcommands while preserving thin shell `scripts/bsim/cli.mjs` and `scaffold/templates/run/bin/bsim.mjs`.
   - **Wave 5 (`allowJs: false`, Retire Host Bridge & Two-Step Clean Settlement)**: set `tsconfig.host.json` `allowJs: false` (dropping `.mjs` globs from `include`), retire `checks/types/dsh-host-bridge.d.ts` + `tsconfig.host-bridge.json`, wire `tests/contracts/dsh-host-contracts.spec.mjs` to live `.ts` modules + real `vendor/dsh` declarations, settle `_dist/` + `mutants` (`61/61`).
2. **Strict Type Discipline Across Boundaries (`R-030`)**:
   - Every disk JSON / CLI / HTTP input enters as `unknown` and narrows via explicit guards without `as unknown as` (`verify-no-unknown-casts`) or `any` (`oxlint`).
   - `tsconfig.host.json` enables `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, and `noUnusedParameters` while keeping emitted `lib/types/**/*.d.ts` valid under `NodeNext` (`verify-node-next-types`) and documented for public APIs (`verify-export-jsdoc`).

## Alternatives

- Migrating in a single unlayered batch or keeping `allowJs: true` permanently: rejected because cyclic cross-module types would obscure real errors until the end, while leaving `allowJs: true` would permit implicit-any drift.
- Keeping `checks/types/dsh-host-bridge.d.ts` alongside TypeScript host modules: rejected because a separate `.d.ts` bridge risks drifting from live host code (`dsh-host-contracts` should test real compiled TypeScript modules + real `vendor/dsh` contracts).
- Promote to openspec/rejected/: no (all architectural guardrails already live in `R-001..R-059`)

## Risks / Trade-offs

- **Cyclic `src/lib/` imports in Wave 2**: `state.mjs`, `navigation.mjs`, `check.mjs`, `ledger.mjs`, `brief.mjs`, `gates/final.mjs`, and `gates/read-state.mjs` form an existing runtime cycle. Wave 2 migrates the whole cyclic group coherently with clean explicit return types (required for cyclic TS inference and `tsc -b` declarations).
- **`baseline-guard.mjs` 1:1 rename continuity**: Renaming keys in `coverage-baseline.json` must preserve identical stems (`foo.mjs -> foo.ts`) without raising `maxUncovered` or expanding `ignore.lines` (`R-053`).

## Migration Plan

none

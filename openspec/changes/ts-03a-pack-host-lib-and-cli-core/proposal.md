# Proposal: ts-03a-pack-host-lib-and-cli-core

## Why

After `ts-03b` (`1/2`) established compiled `lib/` distribution, dual-mode `cli.mjs` forwarding, and zero-debt `src/index.ts`, the remaining 99 internal modules in `packages/bizsim-pack/` (`src/host/`, `src/hitl/`, `src/cockpit/`, `src/lib/`, `scripts/bsim/` internals) still live as loose `.mjs` checked with `--noImplicitAny false`, carry 11 `.jscpd.json` exact code clones, and rely on an out-of-tree `checks/types/dsh-host-bridge.d.ts` facade instead of strict compiled `.ts` against `vendor/dsh` peer types and `<pack>/src/shared/` DTOs.

## 可观察断言

- 入口: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings`
- 看到: Zero internal `.mjs` modules remain in `packages/bizsim-pack/` outside the 2 permanent exceptions (`scripts/bsim/cli.mjs`, `scaffold/templates/run/bin/bsim.mjs`), `tsconfig.host.json` compiles with `allowJs: false` under strict TypeScript, `checks/types/dsh-host-bridge.d.ts` is retired, `pnpm lint` and `pnpm dup` report 0 warnings/errors and 0 clones, `coverage-baseline.json` + `complexity-budget.json` stay non-relaxed, and `61/61` mutants kill cleanly.
- 反例: Re-introducing an internal `.mjs` file fails `language-discipline`; loosening a type check or adding `as unknown as` / `@ts-ignore` fails `verify-no-unknown-casts` / `static-shapes`; duplicating blocks fails `pnpm dup`; relaxing coverage or missing a mutant fails `baseline-guard` / `test:mutants`.

## What Changes

- Bottom-up migrate all remaining 99 internal `.mjs` modules (`src/lib/` 60, `src/host/` 6, `src/hitl/` 2, `src/cockpit/` 7, `scripts/bsim/` 24) to strict erasable `.ts` (`noImplicitAny`, `strictNullChecks`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), removing every replaced `.mjs` file and flipping `packages/bizsim-pack/tsconfig.host.json` to `allowJs: false`.
- Connect host/cockpit/CLI modules directly to `packages/bizsim-pack/src/shared/` DTOs and real `@deepseek-ai/*` peer types, updating `tests/contracts/dsh-host-contracts.spec.mjs` to validate host exports directly and retiring `checks/types/dsh-host-bridge.d.ts` + `checks/types/tsconfig.host-bridge.json`.
- Eliminate all 11 `.jscpd.json` clones across `packages/bizsim-pack/`, satisfy `oxlint` (`typeAware: true`, `@stylistic/max-len: 140`) and `checks/gates/complexity.mjs`, preserve `CHARTER.md` §12 `document-only` single-writer boundaries, and update `coverage-baseline.json`, `mjs-legacy-baseline.json`, `checks/mutants/run.mjs`, gates, tests, and docs cleanly.
- 明确不做：不迁移两项永久 `.mjs` 例外（`packages/bizsim-pack/scripts/bsim/cli.mjs` 与 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`）、不动任何 `vendor/dsh/` 文件（`R-001`）、不新增包外运行时 `dependencies`（`R-003`）、不放松任何基线（`R-053`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/hitl/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/scripts/bsim/`, `checks/gates/`, `checks/mutants/`, `checks/quality/`, `tools/`, `tests/`, `docs/`
- Compatibility: Public host exports (`{ name, Config, apply }`), tarball runtime layout (`lib/{index,bsim-cli,client}.js`, `scripts/bsim/cli.mjs`), schema versions, CLI flags/exit codes, and HTTP cockpit API behavior remain unchanged (`x-conforms-to`).
- Acceptance: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard -- --base 7f01b0eb`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, `pnpm test:mutants`, and clean `vendor/dsh/` all PASS.

## Decomposition

- source_issue: `2026-12-07-ts-03-pack-host-lib-and-lib-distribution`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 (`ts-03b`, `1/2`, archived) delivered the `class: protected` compiled `lib/` distribution cutover and bare-Node wrapper unblocking Node 24 `node_modules/` execution; Change 2 (`ts-03a`, `2/2`, `class: contract`) finishes converting all remaining 99 internal `.mjs` modules to strict `.ts`, eliminates all 11 clones, and retires the temporary host bridge.
- not_split_because: The remaining 99 internal `.mjs` modules share cyclic domain types (`state`/`navigation`/`ledger`/`gates`/`cockpit`) and flip `tsconfig.host.json` (`allowJs: false`) atomically inside one `class: contract` change landed cleanly in 5 internal bottom-up waves.
- landing_order: `1/2 ts-03b-pack-lib-distribution-cutover (archived) -> 2/2 ts-03a-pack-host-lib-and-cli-core`

## Change Focus

- primary owner: `packages/bizsim-pack/src/` and `packages/bizsim-pack/scripts/bsim/` internal TypeScript codebase & compiler config (`packages/bizsim-pack/tsconfig.host.json`)
- seam: protocol
- bounded question: How to convert the remaining 99 internal `.mjs` modules across `src/lib/`, `src/host/`, `src/hitl/`, `src/cockpit/`, and `scripts/bsim/` into strict erasable `.ts` without runtime drift, clone debt, cyclic breakage, bridge duplication, or baseline relaxation?
- adjacent contracts: `platform/host-boundary`, `platform/distribution`, `platform/deployment`, `CHARTER.md`
- evidence seam: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- not in scope: Modifying `scripts/bsim/cli.mjs` or `scaffold/templates/run/bin/bsim.mjs` runtime forms, editing `vendor/dsh/` (`R-001`), or refactoring repo scripts/tests in `checks/`, `tools/`, `probes/`, `tests/` (`2026-12-07-ts-04-scripts-and-vitest-convergence`).
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/testing.md`, `docs/distribution/contract.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/tsconfig.host.json` & `checks/quality/mjs-legacy-baseline.json`
- discovery entry: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings`
- earliest capture layer: `static-shapes`, `language-discipline`, `node-next-types`, `export-jsdoc`, `document-only`, `oxlint`, `jscpd`, and `checks/mutants/run.mjs`

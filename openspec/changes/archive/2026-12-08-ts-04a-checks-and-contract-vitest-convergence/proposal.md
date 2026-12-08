# Proposal: ts-04a-checks-and-contract-vitest-convergence

## Why

After Issue 3 completed strict TypeScript migration across the entire product package (`packages/bizsim-pack/`), the verification plane (`checks/`, 61 `.mjs` modules with 6 duplicated blocks), repository policy suites (`tests/checks/`, 73 `.mjs` + 5 `node:test` `.ts` suites), contract suites (`tests/contracts/`, 56 `.spec.mjs` suites), and host suites (`tests/lib/host/`, 10 `.spec.mjs` suites) still run on legacy `.mjs` and a split `node:test` runner while Vitest 4 handles only `jsdom` client specs (`--project client`). Migrating `checks/` to strict erasable `.ts`, eliminating its 6 clones, introducing a hermetic Vitest `--project node` with unified LCOV union merging, and converging `tests/checks/`, `tests/contracts/`, and `tests/lib/host/` onto TypeScript + Vitest 4 validates the gate/contract plane before finishing remaining tools/probes/legacy suites in Phase 4B (`2/2`).

## 可观察断言

- 入口: `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- 看到: Zero `.mjs` files remain under `checks/`, `tests/checks/`, `tests/contracts/`, and `tests/lib/host/`; `pnpm lint` and `pnpm dup` report zero warnings/errors and zero clones across `checks/`; `pnpm verify --strict-warnings` passes all 29 gates with zero warnings (including `surface` and `doc-maps`); `vitest.config.ts` executes both `client` (`jsdom`) and `node` (`node`, hermetic `DSH_HOME`) projects; `pnpm test:coverage` passes both host (`104`) and client (`43`) baselines without relaxation; and `pnpm test:mutants` kills `61/61` mutants.
- 反例: Leaving an undocumented retired `checks/` `.mjs` reference in frozen archives or adding an unreferenced row in `surface-redirects.md` fails `surface --strict-warnings`; importing `checks/gates/index.ts` or `checks/verify/*` from `probes/` or `tools/` fails `dependency-direction.test.ts`; loosening `coverage-baseline.json`, `suite-census.json`, or `mutants/baseline.json` fails `baseline-guard`.

## What Changes

- Migrate all `61` `.mjs` modules under `checks/` (`gates/`, `verify/`, `quality/`, `release/`, `mutants/`, `test/`, `report/`, and `terms.ts`) to strict erasable `.ts` executed via `tsx` / Node 24, eliminate all `6` clones in `checks/`, update `package.json` scripts and consumers, prune migrated entries from `checks/quality/mjs-legacy-baseline.json`, and register frozen-referenced `checks/` `.mjs` → `.ts` redirects in `docs/reference/surface-redirects.md` and `checks/gates/surface.ts`.
- Add Vitest `node` project (`vitest.config.ts` + `tests/helpers/vitest-node-setup.ts`) and extend `checks/test/lanes.ts`, `checks/test/run.ts`, `checks/mutants/run.ts`, `tools/backlog/prove-red.mjs`, and `tools/openspec/map-guard.mjs` so Node and client suites execute in matching Vitest projects while preserving union-merged LCOV coverage and mutant killing (`61/61`).
- Migrate all `78` suites in `tests/checks/`, all `56` legacy `.mjs` suites in `tests/contracts/` (reaching `63/63` `.ts`), and all `10` `.spec.mjs` suites in `tests/lib/host/` to strict `.ts` on Vitest 4 (`import { test } from 'vitest'` + `node:assert/strict` assertions preserved verbatim per `R-030`), updating `tests/contracts/README.md`, `tests/checks/README.md`, `checks/test/suite-census.json`, `docs/reference/spec-trace.md`, and `openspec/schemas/bizsim/schema.yaml`.
- 明确不做：不迁移 `tools/`（仅更新引用 `checks/` 及 `prove-red`/`map-guard` 的必要接线）、`probes/`、`snapshots/` 或剩余域的 `node:test` 套件（`tests/lib/{case,cockpit,delivery,evidence,gates,method,run}`、`tests/cli`、`tests/hitl`、`tests/evidence`、`tests/installation`、`tests/entry`），不核销临时 `.mjs` 测试/脚本例外（留待 `2/2 ts-04b-tools-probes-and-legacy-tests-closure`），不触碰任何 `packages/bizsim-pack/**` 与 `vendor/dsh/**` 文件（`R-001`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `package.json`, `vitest.config.ts`, `checks/`, `tests/helpers/vitest-node-setup.ts`, `tests/helpers/vitest-client-setup.ts`, `tests/helpers/README.md`, `tests/checks/`, `tests/contracts/`, `tests/lib/host/`, `tools/backlog/prove-red.mjs`, `tools/openspec/map-guard.mjs`, `docs/reference/surface-redirects.md`, `docs/reference/spec-trace.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/schema.yaml`, `.github/workflows/release-canary.yml`
- Compatibility: Shipped `packages/bizsim-pack/**` and `vendor/dsh/` stay completely untouched; CLI scripts, verify reports (`runtime/reports/verify/`), JUnit reports (`runtime/reports/test/`), mutant IDs (`M1..M61`), and baseline files remain backwards-compatible across 4A and 4B.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard -- --base 9d61da5f`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, and `pnpm test:mutants` (`61/61` killed) all pass with zero `vendor/dsh/` and zero `packages/bizsim-pack/**` diffs.

## Decomposition

- source_issue: `2026-12-07-ts-04-scripts-and-vitest-convergence`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Splitting Phase 4 into `4A` (`checks/` + core policy/contract/host Vitest suites + mutant/prove-red/map-guard convergence) and `4B` (`tools/`/`probes/`/`snapshots/` + remaining legacy `node:test` suites + retiring the dual runner and temporary `.mjs` exceptions) ensures the verification plane itself runs under strict TypeScript and Vitest 4 before validating Phase 4B bulk migration.
- not_split_because: Migrating `checks/`, adding Vitest `--project node`, and migrating the three high-frequency test trees (`tests/checks/`, `tests/contracts/`, `tests/lib/host/`) share runner, surface redirect, mutant-suite, and coverage-merge contracts that must land together cleanly without breaking `pnpm verify --strict-warnings` or `pnpm test:mutants`.
- landing_order: `ts-04a-checks-and-contract-vitest-convergence` (1/2) -> `ts-04b-tools-probes-and-legacy-tests-closure` (2/2)

## Change Focus

- primary owner: `checks/`, `vitest.config.ts`, `tests/checks/`, `tests/contracts/`, `tests/lib/host/`
- seam: gate
- bounded question: How to migrate all `61` `checks/` modules to strict erasable `.ts`, introduce Vitest `--project node` with unified LCOV union merging, and converge `144` core policy/contract/host suites onto Vitest 4 with zero clones, zero lint errors, zero strict-warning drift, and zero mutant/coverage regression?
- adjacent contracts: `CHARTER.md` §11, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `docs/reference/surface-redirects.md`
- evidence seam: `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- not in scope: Migrating `tools/`, `probes/`, `snapshots/`, or remaining legacy test trees (`ts-04b`), modifying `packages/bizsim-pack/**`, or modifying `vendor/dsh/**`.
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `docs/engineering/repo-hygiene.md`

## Approval

- none: not a protected surface (guarded `seam: gate` / `checks/gates/` requires independent `reviewer: subagent:<id>` or `review: user` at closeout)

## Routing

- class: contract
- single home: `checks/` & `vitest.config.ts` & `checks/test/lanes.ts`
- discovery entry: `pnpm verify --strict-warnings && pnpm test:coverage`
- earliest capture layer: `typecheck`, `oxlint`, `jscpd`, `surface`, `doc-maps`, `dependency-direction.test.ts`, `baseline-guard`, and `checks/mutants/run.ts`

# Design

## Context

- `checks/` owns 61 `.mjs` modules (gates, verify runners, release verdicts, quality baselines, test runner, mutant runner, JUnit reporter) plus `tsc --allowJs` legacy helpers and 6 duplicated blocks across `docs-links`, `release/artifact`, `openspec`, `verify-client-domain-graph`/`verify-plugin-entry-exports`, and `home-canary-smoke`/`upgrade-smoke`.
- Vitest 4 (`vitest.config.ts`) currently only declares `client` (`jsdom`), `whole-client` (`jsdom`), and `unit` (`*.vitest.ts`), while `checks/test/run.ts` previously routed `node:test` suites separately and union-merged Node LCOV with Vitest `@vitest/coverage-v8` LCOV.
- `tests/checks/` (78 suites), `tests/contracts/` (56 `.mjs` + 7 `.ts`), and `tests/lib/host/` (10 `.mjs`) are ready for convergence onto strict `.ts` + Vitest 4 without touching `packages/bizsim-pack/**` or `vendor/dsh/`.
- Checked rejected: R-001, R-030, R-046, R-049, R-051, R-052, R-053, R-055, R-058 (checked `repo`, `platform`, `cockpit`; none violated — `vendor/dsh/` untouched, `node:assert/strict` assertions preserved verbatim per `R-030`, browser E2E stays in `probes/e2e/` per `R-046`, single-verb face separation + surface redirects kept per `R-051`, zero baseline relaxation per `R-053`).

## Goals / Non-Goals

- Goals:
  - Migrate 100% of `checks/` legacy `.mjs` scripts (61 files) to strict erasable `.ts`, eliminate all 6 clones in `checks/`, pass `tsconfig.scripts.json`, `oxlint --type-aware`, `verify-no-unknown-casts`, and `--strict-warnings`.
  - Add `vitestProjectOf(root, rel)` and `--project node` in `vitest.config.ts` with `tests/helpers/vitest-node-setup.ts` (`DSH_HOME` temp home preload + `afterAll` `tempDir()` cleanup) and full `packages/bizsim-pack/{src,scripts/bsim}` Vitest coverage union-merged cleanly via `mergeLcovTexts`.
  - Migrate all `78` suites in `tests/checks/`, `56` `.mjs` suites in `tests/contracts/` (total `63` `.ts`), and `10` `.spec.mjs` suites in `tests/lib/host/` to `.ts` under Vitest 4, keeping every mutant (`61/61`), census count, and `prove-red` / `map-guard` green.
- Non-Goals:
  - Migrating `tools/`, `probes/`, `snapshots/`, or remaining legacy test suites (`ts-04b`), retiring temporary `.mjs` baseline entries still owned by `tools/`, `probes/`, `snapshots/`, or remaining legacy suites, or touching `packages/bizsim-pack/**` / `vendor/dsh/`.

## Decisions

- **Strictly erasable `checks/**/*.ts` invoked via `tsx`**: Every migrated `.ts` file under `checks/` uses erasable TypeScript syntax (`import type`, no parameter properties/enums) so both `tsx` (used in `package.json` scripts & `vitest.config.ts`) and Node 24 native type-stripping (`node -e "import(...)"`) load them cleanly during the 4A->4B bridge window where `tools/**/*.mjs` and legacy `tests/**/*.mjs` still statically import `checks/**/*.ts`.
- **Two Vitest projects (`client` vs `node`) dispatched cleanly from one `checks/test/run.ts` invocation**:
  - `checks/test/lanes.ts` exports `vitestProjectOf(root, rel)` returning `'whole-client'`, `'client'`, `'node'`, or `null`. Suites in `tests/checks/`, `*.e2e.*`, `*.entry.*`, and pure host/contract suites without client/DOM imports run under `--project node` with `environment: 'node'` and `tests/helpers/vitest-node-setup.ts`. Suites with `.tsx` or client/React/DOM imports run under `--project client` with `environment: 'jsdom'` and `tests/helpers/vitest-client-setup.ts`.
  - `checks/test/run.ts` runs `--project client` and/or `--project node` in one `vitest run` call (setting `BSIM_COVERAGE_SCOPE=client` for `test:coverage:client` or full pack scope otherwise) so `@vitest/coverage-v8` instruments covered `packages/bizsim-pack/{src,scripts/bsim}` modules cleanly and `mergeLcovTexts` unions them with `lcov-node.info` from remaining 4B legacy `node:test` suites.
- **Exact frozen-referenced surface redirects**: `docs/reference/surface-redirects.md` and `checks/gates/surface.ts` (`RETIRED_PREFIXES`, `RETIRED_TARGETS`) list only the migrated `checks/` `.mjs` → `.ts` files referenced inside frozen archives (`openspec/changes/archive`, `_backlog/_archive`) plus same-stem `.mjs -> .ts` validation in `redirectTargetErrors` and `tsx`/`.ts` support in `scriptClosure`. Unreferenced `checks/` `.mjs` paths stay unlisted so `verify --strict-warnings` avoids spurious unused-row warnings.
- **Preserve `node:assert/strict` + `test(` calls (`R-030` / census parity)**: All 144 migrated suites use `import { test } from 'vitest'` (converting `t.after` -> `onTestFinished`, `t.skip` -> `ctx.skip`) without rewriting assertions to `expect(...)`, preventing accidental semantic changes or `suite-census.json` drops.

## Alternatives

- Migrating `checks/`, `tools/`, `probes/`, and all `279` `node:test` suites in a single unlayered change: rejected because converting `checks/` and high-frequency suites first lets TypeScript + Vitest 4 self-validate before Phase 4B converts `tools/`/`probes/`/`snapshots/` and retires temporary `.mjs` baseline exemptions.
- Rewriting `2,733` `node:assert/strict` assertions to Vitest `expect(...)` during migration: rejected (`R-030`) due to silent assertion semantic drift risk and unnecessary diff churn; keeping `import assert from 'node:assert/strict'` with `import { test } from 'vitest'` preserves exact assertion behavior and `suite-census.json` counts.
- Promote to openspec/rejected/: no (local Phase 4A migration implementing the already-decided architecture cleanly; all durable guardrails `R-051..R-058` remain unchanged)

## Risks / Trade-offs

- **Vitest V8 vs Node V8 LCOV line offsets**: Merging `lcov-node.info` and `vitest-coverage/lcov.info` via `mergeLcovTexts` sums hit counts by normalized repo-relative `SF:` and line number. -> Verify full `pnpm test:coverage` + `pnpm posttest:coverage` immediately after migrating `tests/checks/` and `tests/contracts/`/`tests/lib/host/` and adjust only `checks/test/run.ts` / `vitest.config.ts` scope if duplicate/virtual source-map paths differ.
- **`jsdom` vs `node` misclassification**: A host/contract suite that only mentions `/src/client/` inside comments or strings is stripped by `stripComments`, while literal imports to `src/client/` route to `client` (where client modules may expect browser globals/React JSX transform). -> Route every file importing `src/client/` or `client-harness` to `--project client` (except `tests/checks/` which are Node policy suites, e.g. `probes-ia.test.ts` importing `dictionaries-en.ts` pure data).

## Migration Plan

`9d61da5f` -> Wave 4A-1 (`checks/` 61 files -> `.ts`, 6 clones removed, `vitest --project node`, runners/surface/deps wired) -> Wave 4A-2 (`tests/checks/` 78 suites -> `.test.ts` on Vitest 4) -> Wave 4A-3 (`tests/contracts/` + `tests/lib/host/` 66 `.mjs` suites -> `.spec.ts` on Vitest 4, full coverage + census verified) -> Wave 4A-4 (`61/61` mutant proof, independent subagent audit, `--strict-warnings`, archive `ts-04a`).

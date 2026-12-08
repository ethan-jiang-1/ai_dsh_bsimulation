# Tasks

## 1. Wave 4A-1 — Migrate All `61` `checks/` Scripts to Strict `.ts` & Wire Vitest `node` Project

- [x] 1.1 Migrate all `61` `.mjs` modules across `checks/` (`gates/`, `verify/`, `quality/`, `release/`, `mutants/`, `test/`, `report/`, and `terms.ts`) to strict erasable `.ts`, deleting all `.mjs` files under `checks/`.
- [x] 1.2 Eliminate all `6` duplicate code blocks across `checks/` (`docs-links`, `release/artifact`, `openspec`, `verify-client-domain-graph` / `verify-plugin-entry-exports`, `home-canary-smoke` / `upgrade-smoke`).
- [x] 1.3 Add `vitestProjectOf` / `discoverVitestSuitesByProject` (`checks/test/lanes.ts`), `tests/helpers/vitest-node-setup.ts`, Vitest `node` project + dual coverage scope (`vitest.config.ts`, `checks/test/run.ts`), and update `checks/mutants/run.ts`, `tools/backlog/prove-red.mjs`, `checks/gates/surface.ts`, `docs/reference/surface-redirects.md`, `package.json`, `checks/quality/mjs-legacy-baseline.json`, and active references. Verify `pnpm typecheck && pnpm lint && pnpm dup && pnpm check:baseline-guard -- --base 9d61da5f && pnpm verify --strict-warnings && pnpm test:coverage`.

## 2. Wave 4A-2 — Migrate All `78` `tests/checks/` Suites to Vitest 4 (`.test.ts`)

- [ ] 2.1 Migrate all `73` `.test.mjs` and `5` `node:test` `.test.ts` suites under `tests/checks/` (all 11 families) to strict `.test.ts` under Vitest `--project node`, preserving `node:assert/strict` assertions and converting `t.skip` / `t.after` cleanly.
- [ ] 2.2 Update `tests/checks/README.md`, `checks/mutants/run.ts` (`M21, M27, M31, M32, M33, M37, M38`), `package.json` (`test:bilingual`), `openspec/schemas/bizsim/schema.yaml`, `docs/`, `checks/quality/mjs-legacy-baseline.json`, and `checks/test/suite-census.json`; add same-stem `.mjs -> .ts` negative control in `surface.test.ts`; verify `pnpm test:checks`, `pnpm verify:fast`, `pnpm lint`, `pnpm typecheck`, `pnpm check:baseline-guard -- --base 9d61da5f`.

## 3. Wave 4A-3 — Migrate `tests/contracts/` (`.mjs` -> `.ts`) & `tests/lib/host/` to Vitest 4

- [ ] 3.1 Migrate all `56` `.spec.mjs` suites in `tests/contracts/` (completing `63/63` `.ts`) and all `10` `.spec.mjs` suites in `tests/lib/host/` to strict `.spec.ts` on Vitest 4 (`client` vs `node` projects).
- [ ] 3.2 Update `tools/openspec/map-guard.mjs`, `checks/mutants/run.ts`, `package.json` (`test:bilingual`), `tests/contracts/README.md`, `docs/reference/spec-trace.md`, `docs/engineering/testing.md`, `checks/quality/mjs-legacy-baseline.json`, and `checks/test/suite-census.json`; verify `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm verify --strict-warnings`.

## 4. Wave 4A-4 — Full Mutant Proof, Independent Audit & Clean Settlement

- [ ] 4.1 Run full `pnpm test:mutants` (`61/61` killed), `pnpm test:page`, `pnpm test:entry`, and spawn independent `research` subagent audit over `9d61da5f..HEAD`, fixing any findings and re-verifying all checks on clean tree with zero `vendor/dsh/` or `packages/bizsim-pack/` modifications.

## 5. Sighting

- [ ] 5.1 Real entry: `pnpm verify --strict-warnings` and `pnpm test:coverage` run 100% TypeScript gates (`checks/*.ts`) plus Vitest `--project node` and `--project client` end-to-end with union-merged LCOV.
- [ ] 5.2 Falsifier: verify `dependency-direction`, `surface`, `language-discipline` suites (`tests/checks/gates/`), `pnpm dup`, and all `61/61` mutants fail when their invariants are broken.

## Delivery Record

- 外部行为: 无变更（`packages/bizsim-pack/**` 与 `vendor/dsh/` 零改动；CLI 命令、verify 报告及测试语义保持一致）
- 影响面: `package.json`, `vitest.config.ts`, `checks/`, `tests/helpers/`, `tests/checks/`, `tests/contracts/`, `tests/lib/host/`, `tools/`, `docs/`, `openspec/schemas/bizsim/schema.yaml`, `.github/workflows/release-canary.yml`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate runtime drift / Vitest project misrouting / LCOV union merge gap / surface redirect warning / census or mutant regression
- 选层理由: `checks/` typecheck, `oxlint`, `jscpd`, `verify --strict-warnings` (29 gates), `test:coverage` (Node + Vitest client + Vitest node), and `61/61` mutants exercise the migrated gates and suites directly at L0 without live model calls.
- 台阶: n/a (verification-plane and test-harness convergence; product pack untouched)
- 实际跑了什么: Not collected
- 证据坐标: Not collected
- 先红检查: Not collected
- 未执行的检查: Not collected

## Deviation Register

- none: scoped to Phase 4A (`ts-04a-checks-and-contract-vitest-convergence`)

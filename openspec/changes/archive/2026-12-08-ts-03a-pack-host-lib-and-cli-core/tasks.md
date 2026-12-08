# Tasks

## 1. Wave 1 — Foundation `src/lib/` Acyclic Modules (19 Files + 4 Clones)

- [x] 1.1 Migrate layers 0–4 acyclic foundation modules (`value`, `document`, `calc`, `case-tar`, `ingest-zip`, `ingest-pdf`, `setup-record`, `ingest-ooxml`, `md`, `paths`, `read`, `write`, `session-log`, `decisions`, `manual`, `pack-id`, `posture`, `workspace`, `present-receipt`) to strict erasable `.ts`.
- [x] 1.2 Eliminate the 4 duplicate blocks (`document`, `ingest-ooxml`, `ingest-pdf`, `session-log`), update all consumers, `checks/gates/document-only.mjs`, `checks/mutants/run.mjs`, `checks/quality/{coverage-baseline,mjs-legacy-baseline}.json`, and `tools/release/manual-facts.mjs`, and verify build/lint/dup/tests.

## 2. Wave 2 — Core Domain State, Operations, Builders & 17 Gates (`src/lib/` Remaining 40 Modules)

- [x] 2.1 Migrate remaining `src/lib/` core modules and `src/lib/gates/*` to strict `.ts` cleanly with zero cycles breaking TS declaration emission.
- [x] 2.2 Eliminate the remaining `src/lib/` clones (`gates/authorize`+`review`+`sources`, `trace`), update consumers, gates, and baselines, and verify clean build/lint/dup/tests.

## 3. Wave 3 — Host, HITL, Cockpit & Diagnostics (`16` Modules + `src/shared/` Integration)

- [x] 3.1 Migrate `src/host/*` (6), `src/hitl/*` (2), `src/cockpit/*` (7), and `src/lib/trajectory-diagnose` to strict `.ts` consuming real `@deepseek-ai/*` types and `<pack>/src/shared/` DTOs.
- [x] 3.2 Eliminate the `cockpit/` clones (`process`+`projection`, `routes`), update consumers, gates, and baselines, and verify host/client/whole-client suites.

## 4. Wave 4 — CLI Core (`scripts/bsim/` 24 Modules)

- [x] 4.1 Migrate `scripts/bsim/{args,env,profile-patch,workspace}` and all 20 `scripts/bsim/commands/*` modules to strict `.ts` while preserving permanent exceptions `scripts/bsim/cli.mjs` and `scaffold/templates/run/bin/bsim.mjs`.
- [x] 4.2 Update CLI consumers, `document-only.mjs`, `checks/mutants/run.mjs`, baselines, and docs; verify all CLI/e2e/installation tests pass.

## 5. Wave 5 — `allowJs: false`, Bridge Retirement & Clean Settlement

- [x] 5.1 Flip `packages/bizsim-pack/tsconfig.host.json` to `allowJs: false`, retire `dsh-host-bridge.d.ts` + `tsconfig.host-bridge.json`, update `tests/contracts/dsh-host-contracts.spec.mjs` to validate host `.ts` modules directly against `vendor/dsh` `.d.ts` contracts, and verify zero clones/lint errors/debt.
- [x] 5.2 Complete independent review, run full verification (`pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, `pnpm test:mutants`), and perform two-step clean settlement.

## 6. Sighting

- [x] 6.1 Real entry: `pnpm build:pack && pnpm typecheck` compiles the entire pack with `allowJs: false`, and `pnpm test:entry` runs bare-Node isolated installation cleanly.
- [x] 6.2 Falsifier: verify `language-discipline` fails on any left-over internal `.mjs`, `verify-no-unknown-casts` fails on unsafe casts, `pnpm dup` fails on clones, and all `61/61` mutants kill cleanly.

## Delivery Record

- 外部行为: 无变更（`x-conforms-to` `platform/host-boundary`、`platform/distribution`、`platform/deployment`；Host 导出、Tarball 分发面、CLI 命令/退出码与 Cockpit 行为保持完全一致）
- 影响面: `CHARTER.md`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/hitl/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/scripts/bsim/`, `checks/README.md`, `checks/terms.mjs`, `checks/gates/`, `checks/mutants/`, `checks/quality/`, `checks/release/`, `checks/types/`, `tools/build/`, `tools/dev/`, `tools/release/`, `tests/`, `docs/`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: implicit-any drift / circular TS inference / unsafe unknown cast / code clone / coverage or mutant regression
- 选层理由: Strict `tsc -b` (`allowJs: false`), `oxlint --type-aware`, `verify-node-next-types`, `verify-no-unknown-casts`, `jscpd`, host+client V8 coverage, `61/61` mutant killing, whole-client Vitest, and bare-Node tarball install directly verify every boundary without live LLM keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis Loader lifecycle, compiled artifact bare-Node install)
- 实际跑了什么: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm check:baseline-guard -- --base 7f01b0eb && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:entry && pnpm test:mutants`
- 证据坐标: `4d4e35eb..8e0a80be` (`8b48de73` `checks/mutants/baseline.json` `61/61` killed, `e4b56c5f` `checks/release/artifact-manifest.json` + `_dist/安装手册.md`); `pnpm build:pack` / `pnpm typecheck` PASS; `pnpm lint` `0/0` (164 files); `pnpm dup` `0` clones (148 files); `pnpm verify --strict-warnings` 29/29 PASS (0 warnings); `pnpm test:coverage` 263 files / 2520 cases (Node 2203/2203 + Vitest client 317/317, host 104 files PASS, client 43 files PASS); `pnpm test:coverage:client` 23 files / 317/317 PASS; `pnpm test:client:whole` 6 files / 41/41 PASS; `pnpm test:bilingual` 63/63 + 38/38 PASS; `pnpm test:page` `dom-replay` ok:true; `pnpm test:entry` 1/1 PASS; `vendor/dsh` clean (`9c2670d3bc`)
- 先红检查: `tests/checks/gates/language-discipline.test.ts` (3/3 PASS: rejects stray `.mjs` and stale legacy entries), `tests/checks/gates/ts-structural-guards.test.ts` (PASS: catches unsafe unknown casts), `tests/contracts/dsh-host-contracts.spec.mjs` (4 TS compiler negative probes on `PreToolDecision` / `InspectorService` / `WebRoute`), `tests/contracts/defensive-coverage.spec.mjs` + `tests/lib/cockpit/routes-adversarial.spec.mjs`, and `checks/mutants/run.mjs` (`61/61` killed, including `M54`)
- 未执行的检查: none

## Deviation Register

- none: scoped to Issue 3 Change 2 (`ts-03a-pack-host-lib-and-cli-core`)

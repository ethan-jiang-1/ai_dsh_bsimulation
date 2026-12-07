# Tasks

## 1. Shared Core & Client Bundler Upgrade

- [x] 1.1 Create zero-`node:*` shared core module(s) under `packages/bizsim-pack/src/` shared cleanly by `packages/bizsim-pack/tsconfig.host.json` and `packages/bizsim-pack/tsconfig.client.json`.
- [x] 1.2 Upgrade `tools/build/client.mjs` to `tsdown` / `rolldown` + `lightningcss` CSS Modules & scoped `<style data-plugin="dsh-bizsim-pack">` compilation into `packages/bizsim-pack/client/client.js`, updating `checks/gates/pack.mjs`.

## 2. 3-Layer TSX / CSS Modules Refactor & Debt Zeroing

- [x] 2.1 Refactor `packages/bizsim-pack/src/client/` into 3-layer TSX/TS + CSS stylesheets/modules, delete former `react.mjs`, eliminate `var` & `createElement` glue, update `packages/bizsim-pack/src/client/README.md`, and zero `checks/quality/client-domain-graph.baseline.json` + prune `checks/quality/mjs-legacy-baseline.json`.
- [x] 2.2 Remove the 400-line cap from `tests/contracts/client-modules.spec.mjs`, retire former `dsh-client-bridge.d.ts` (see `docs/reference/surface-redirects.md`), and update `tests/contracts/dsh-client-contracts.spec.mjs`.

## 3. Whole-Client Split, Vitest Coverage & Client Mutants

- [x] 3.1 Extract shared `TestClient`/`RemoteMock`/route harness into `tests/helpers/whole-client-harness.ts` (updating `tests/helpers/README.md`), split former `dsh-whole-client.vitest.ts` into modular `tests/contracts/dsh-whole-client-*.vitest.ts` suites, retire former `whole-client.vitest.config.ts`, and clear temporary ignores in `.oxlintrc.json`, `.oxlintrc.staged.json`, `tsconfig.scripts.json`, and `tools/dev/hooks/pre-commit`.
- [x] 3.2 Configure `@vitest/coverage-v8` client coverage & mixed-runner execution in `vitest.config.ts` and `checks/test/run.mjs`, migrate client `.spec` tests to Vitest TSX/TS, update `checks/quality/coverage-baseline.json` and `checks/quality/baseline-guard.mjs` without loosening, and rewire the 10 client mutants in `checks/mutants/run.mjs`.

## 4. Verification, Review & Clean Two-Step Settlement

- [x] 4.1 Run `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm posttest:coverage && pnpm posttest:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants` and confirm `vendor/dsh/` clean.
- [x] 4.2 Complete independent `research` subagent review and two-step clean settlement (`pnpm export-dist && pnpm test:mutants --record-baseline`).

## 5. Sighting

- [x] 5.1 Real entry: `pnpm build:client` compiles TSX + CSS Modules cleanly and `pnpm test:page` renders Brief / Process / Settings / Decision Studio / Cases / Quickstart in real headless Chrome with zero overflow/overlap and Focus retention.
- [x] 5.2 Falsifier: verify `verify-client-domain-graph` fails on any cross-domain import or cycle, `language-discipline` fails on any left-over client `.mjs`, and `M45` catches leaked `<style data-plugin="dsh-bizsim-pack">` tags on Cordis `dispose()`.

## Delivery Record

- 外部行为: 无变更（`--conforms-to` `cockpit/ui` 与 `cockpit/projection`；驾驶舱界面、路由与双语行为保持一致）
- 影响面: `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/src/shared/`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/css-modules.d.ts`, `tools/build/client.mjs`, `tools/README.md`, `tools/dev/hooks/pre-commit`, `checks/README.md`, `checks/gates/`, `checks/mutants/`, `checks/quality/`, `checks/release/artifact-manifest.json`, `checks/test/`, `checks/types/`, `vitest.config.ts`, `tsconfig.scripts.json`, `package.json`, `.oxlintrc.json`, `.oxlintrc.staged.json`, `tests/contracts/`, `tests/helpers/`, `tests/checks/`, `tests/lib/`, `docs/architecture/cockpit-copy.md`, `docs/engineering/testing.md`, `docs/reference/surface-redirects.md`, `probes/analyze/defect-families.json`, `probes/e2e/`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: JSX runtime mismatch / CSS style leak on HMR dispose / domain-layer cycle / coverage or mutant regression
- 选层理由: Real `TestClient` jsdom whole-client runtime (`vitest`), CSS Modules bundler verification, `node:test`/`vitest` contract suites, `@vitest/coverage-v8`, mutant injection, and `probes/e2e/dom-replay.mjs` headless Chrome verify every client seam without needing live LLM keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis HMR dispose lifecycle, 66-plugin REAL composition)
- 实际跑了什么: `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm check:baseline-guard -- --base 3418f94e && pnpm test:coverage && pnpm test:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants`（`verify` 27/27 gates PASS；`test:coverage` 261 suites / 2505 cases + host 103 / client 43 coverage PASS；`test:coverage:client` 23 suites / 317 cases PASS；`test:client:whole` 6/6 PASS；`test:bilingual` PASS；`test:page` 8 Chrome views PASS；`test:mutants` 61/61 killed）
- 证据坐标: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/contracts/dsh-whole-client-cases.vitest.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/contracts/dsh-whole-client-settings-locale.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/defensive-coverage-client.spec.ts`, `probes/e2e/dom-replay.mjs`
- 先红检查: `tests/contracts/defensive-coverage-client.spec.ts` 新增 `openTabFromTarget` `this` 绑定回归先红后绿；`checks/gates/verify-client-domain-graph.mjs`、`checks/gates/verify-no-unknown-casts.mjs`、`tests/checks/gates/surface.test.mjs`、`checks/mutants/run.mjs`（61/61 全杀含 M20/M35/M43/M44/M45/M56/M57/M58/M60/M61）全部先红后绿
- 未执行的检查: none

## Deviation Register

- none: scoped to Issue 2 (`ts-02-client-tsx-and-domain-graph`)

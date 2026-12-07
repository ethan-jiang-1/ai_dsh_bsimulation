# Tasks

## 1. Shared Core & Client Bundler Upgrade

- [ ] 1.1 Create zero-`node:*` shared core module(s) under `packages/bizsim-pack/src/` shared cleanly by `packages/bizsim-pack/tsconfig.host.json` and `packages/bizsim-pack/tsconfig.client.json`.
- [ ] 1.2 Upgrade `tools/build/client.mjs` to `tsdown` / `rolldown` + `lightningcss` CSS Modules & scoped `<style data-plugin="dsh-bizsim-pack">` compilation into `packages/bizsim-pack/client/client.js`, updating `checks/gates/pack.mjs`.

## 2. 3-Layer TSX / CSS Modules Refactor & Debt Zeroing

- [ ] 2.1 Refactor `packages/bizsim-pack/src/client/` into 3-layer TSX/TS + CSS stylesheets/modules, delete former `react.mjs`, eliminate `var` & `createElement` glue, update `packages/bizsim-pack/src/client/README.md`, and zero `checks/quality/client-domain-graph.baseline.json` + prune `checks/quality/mjs-legacy-baseline.json`.
- [ ] 2.2 Remove the 400-line cap from `tests/contracts/client-modules.spec.mjs`, retire former `dsh-client-bridge.d.ts` (see `docs/reference/surface-redirects.md`), and update `tests/contracts/dsh-client-contracts.spec.mjs`.

## 3. Whole-Client Split, Vitest Coverage & Client Mutants

- [ ] 3.1 Extract shared `TestClient`/`RemoteMock`/route harness into `tests/helpers/whole-client-harness.ts` (updating `tests/helpers/README.md`), split former `dsh-whole-client.vitest.ts` into modular `tests/contracts/dsh-whole-client-*.vitest.ts` suites, retire former `whole-client.vitest.config.ts`, and clear temporary ignores in `.oxlintrc.json`, `.oxlintrc.staged.json`, `tsconfig.scripts.json`, and `tools/dev/hooks/pre-commit`.
- [ ] 3.2 Configure `@vitest/coverage-v8` client coverage & mixed-runner execution in `vitest.config.ts` and `checks/test/run.mjs`, migrate client `.spec` tests to Vitest TSX/TS, update `checks/quality/coverage-baseline.json` and `checks/quality/baseline-guard.mjs` without loosening, and rewire the 10 client mutants in `checks/mutants/run.mjs`.

## 4. Verification, Review & Clean Two-Step Settlement

- [ ] 4.1 Run `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm posttest:coverage && pnpm posttest:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants` and confirm `vendor/dsh/` clean.
- [ ] 4.2 Complete independent `research` subagent review and two-step clean settlement (`pnpm export-dist && pnpm test:mutants --record-baseline`).

## 5. Sighting

- [ ] 5.1 Real entry: `pnpm build:client` compiles TSX + CSS Modules cleanly and `pnpm test:page` renders Brief / Process / Settings / Decision Studio / Cases / Quickstart in real headless Chrome with zero overflow/overlap and Focus retention.
- [ ] 5.2 Falsifier: verify `verify-client-domain-graph` fails on any cross-domain import or cycle, `language-discipline` fails on any left-over client `.mjs`, and `M45` catches leaked `<style data-plugin="dsh-bizsim-pack">` tags on Cordis `dispose()`.

## Delivery Record

- 外部行为: 无变更（`--conforms-to` `cockpit/ui` 与 `cockpit/projection`；驾驶舱界面、路由与双语行为保持一致）
- 影响面: `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/tsconfig.client.json`, `tools/build/client.mjs`, `checks/gates/pack.mjs`, `checks/quality/`, `checks/mutants/run.mjs`, `checks/test/`, `vitest.config.ts`, `tests/contracts/`, `tests/helpers/`, `docs/engineering/testing.md`, `probes/e2e/dom-replay.mjs`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: JSX runtime mismatch / CSS style leak on HMR dispose / domain-layer cycle / coverage or mutant regression
- 选层理由: Real `TestClient` jsdom whole-client runtime (`vitest`), CSS Modules bundler verification, `node:test`/`vitest` contract suites, `@vitest/coverage-v8`, mutant injection, and `probes/e2e/dom-replay.mjs` headless Chrome verify every client seam without needing live LLM keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis HMR dispose lifecycle, 66-plugin REAL composition)
- 实际跑了什么: 待实施后运行 `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm posttest:coverage && pnpm posttest:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants`
- 证据坐标: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/dsh-whole-client-*.vitest.ts`, `probes/e2e/dom-replay.mjs`
- 先红检查: 待实施后通过 `checks/gates/verify-client-domain-graph.mjs`, `checks/gates/language-discipline.mjs`, and `checks/mutants/run.mjs` 验证负例先红后绿
- 未执行的检查: 全量 Issue 2 验证待实施（open 提交锚点）

## Deviation Register

- none: scoped to Issue 2 (`ts-02-client-tsx-and-domain-graph`)

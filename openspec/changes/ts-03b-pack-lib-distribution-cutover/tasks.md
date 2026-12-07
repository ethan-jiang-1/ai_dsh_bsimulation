# Tasks

## 1. Entry Debt Zeroing, Bundle-Safe Paths & Dual-Mode CLI

- [ ] 1.1 Update `packRoot()` / `resolvePackRoot()` in `packages/bizsim-pack/src/lib/paths.mjs` to walk upward to `cordis.patch.yml` + `package.json` so source and bundled `lib/` callers resolve identically.
- [ ] 1.2 Sink `effectiveWorkingDirOf` and `sessionDirectoryOf` into `packages/bizsim-pack/src/host/workspace.mjs`, migrate `packages/bizsim-pack/src/index.ts` exporting strictly `{ name, Config, apply }` (zero `export default`), and clear `checks/quality/plugin-entry-exports.baseline.json`.
- [ ] 1.3 Split CLI command table into `packages/bizsim-pack/scripts/bsim/cli-main.ts`, convert `packages/bizsim-pack/scripts/bsim/cli.mjs` into the dual-mode forwarding shell, and update `packages/bizsim-pack/scripts/bsim/README.md` + `tests/contracts/doc-structure.spec.mjs`.

## 2. Two-Stage Build & Git-Free Distribution Cutover

- [ ] 2.1 Configure `packages/bizsim-pack/tsconfig.host.json`, create `packages/bizsim-pack/tsdown.config.ts` (two independent single-entry configs for `lib/index.js` and `lib/bsim-cli.js`), update `tools/build/client.mjs` (`lib/client.js`), create `tools/build/pack.ts`, and wire `build` / `build:pack` scripts.
- [ ] 2.2 Remove the old tracked browser bundle from Git; update `packages/bizsim-pack/package.json`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/release/artifact.mjs`, `checks/gates/{pack,hygiene,openspec,docs-links,document-only}.mjs`, `checks/test/run.mjs`, `tools/release/export-dist.mjs`, `tools/dev/gui.sh`, `checks/release/tag-smoke.mjs`, `.github/workflows/release-canary.yml`, `.oxlintrc*.json`, and `checks/quality/mjs-legacy-baseline.json`.

## 3. Consumer Type & JSDoc Gates (RED -> GREEN)

- [ ] 3.1 Implement `checks/gates/verify-node-next-types.ts` and `tests/checks/gates/verify-node-next-types.test.ts` (extensionless specifier fail, missing `.d.ts` fail, broken type fail, valid NodeNext pass).
- [ ] 3.2 Implement `checks/gates/verify-export-jsdoc.ts` (`restrictedPackages` semantics) and `tests/checks/gates/verify-export-jsdoc.test.ts` (undocumented export fail, protocol slots pass, restricted internal exports pass/fail), and register both gates in `checks/gates/index.mjs` + `checks/README.md`.

## 4. Tests, Docs, Baselines, Independent Review & Two-Step Settlement

- [ ] 4.1 Update host/client/CLI/release tests, `probes/e2e/dom-replay.mjs`, live docs, `checks/quality/coverage-baseline.json`, and `checks/test/suite-census.json`; add direct `lib/index.js` Loader tests and `BSIM_CLI_FORCE_LIB=1` tests.
- [ ] 4.2 Complete independent `research` subagent review (`TS Lib Cutover Reviewer`) and run full verification (`pnpm build:pack`, deterministic rebuild hash diff, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard -- --base f48b7896`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, `pnpm run release:upgrade-smoke`, `pnpm run release:home-canary`), two-step settlement (`pnpm export-dist` -> commit -> `pnpm test:mutants --record-baseline` -> commit), and post-settlement clean `pnpm verify --strict-warnings`.

## 5. Sighting

- [ ] 5.1 Real entry: `pnpm build:pack` produces deterministic `lib/{index,client,bsim-cli}.js` + `lib/types/**/*.d.ts` and bare `node` executes `scripts/bsim/cli.mjs` inside an isolated `dsh plugin add` installation (`pack-install` & `tests/entry/pack-install.entry.mjs`).
- [ ] 5.2 Falsifier: verify `verify-node-next-types` fails on extensionless `.d.ts` specifiers, `verify-export-jsdoc` fails on undocumented public exports, `verify-plugin-entry-exports` fails on extra exports or `default`, `pack-artifact` fails on tracked `lib/` or unexpected chunks, and `61/61` mutants kill cleanly.

## Delivery Record

- 外部行为: 待实测回填
- 影响面: `packages/bizsim-pack/package.json`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/tsconfig.client.json`, `packages/bizsim-pack/tsdown.config.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `tools/build/pack.ts`, `tools/build/client.mjs`, `checks/gates/pack.mjs`, `checks/gates/verify-node-next-types.ts`, `checks/gates/verify-export-jsdoc.ts`, `checks/release/artifact.mjs`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: Node 24 `node_modules/` type-stripping / missing chunk or wrong `packRoot` / Cordis `unwrapExports` default leak / extensionless `.d.ts` / tarball drift
- 选层理由: Bare-Node tarball installation (`pack-install`, `tests/entry/pack-install.entry.mjs`), external `NodeNext` `tsc` compilation, real Cordis `Loader` composition on `lib/index.js`, `vitest` whole-client runtime, and `dom-replay` Chrome geometry directly test every shipped boundary without needing live model keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis Loader lifecycle, compiled artifact bare-Node install)
- 实际跑了什么: 待实测回填
- 证据坐标: 待实测回填
- 先红检查: 待实测回填
- 未执行的检查: none

## Deviation Register

- none: scoped to Issue 3 Change 1 (`ts-03b-pack-lib-distribution-cutover`)

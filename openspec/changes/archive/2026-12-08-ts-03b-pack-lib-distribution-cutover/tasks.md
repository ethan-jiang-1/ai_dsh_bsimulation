# Tasks

## 1. Entry Debt Zeroing, Bundle-Safe Paths & Dual-Mode CLI

- [x] 1.1 Update `packRoot()` / `resolvePackRoot()` in `packages/bizsim-pack/src/lib/paths.mjs` to walk upward to `cordis.patch.yml` + `package.json` so source and bundled `lib/` callers resolve identically.
- [x] 1.2 Sink `effectiveWorkingDirOf` and `sessionDirectoryOf` into `packages/bizsim-pack/src/host/workspace.mjs`, migrate `packages/bizsim-pack/src/index.ts` exporting strictly `{ name, Config, apply }` (zero `export default`), and clear `checks/quality/plugin-entry-exports.baseline.json`.
- [x] 1.3 Split CLI command table into `packages/bizsim-pack/scripts/bsim/cli-main.ts`, convert `packages/bizsim-pack/scripts/bsim/cli.mjs` into the dual-mode forwarding shell, and update `packages/bizsim-pack/scripts/bsim/README.md` + `tests/contracts/doc-structure.spec.mjs`.

## 2. Two-Stage Build & Git-Free Distribution Cutover

- [x] 2.1 Configure `packages/bizsim-pack/tsconfig.host.json`, create `packages/bizsim-pack/tsdown.config.ts` (two independent single-entry configs for `lib/index.js` and `lib/bsim-cli.js`), update `tools/build/client.mjs` (`lib/client.js`), create `tools/build/pack.ts`, and wire `build` / `build:pack` scripts.
- [x] 2.2 Remove the old tracked browser bundle from Git; update `packages/bizsim-pack/package.json`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/release/artifact.mjs`, `checks/gates/{pack,hygiene,openspec,docs-links,document-only}.mjs`, `checks/test/run.mjs`, `tools/release/export-dist.mjs`, `tools/dev/gui.sh`, `checks/release/tag-smoke.mjs`, `.github/workflows/release-canary.yml`, `.oxlintrc*.json`, and `checks/quality/mjs-legacy-baseline.json`.

## 3. Consumer Type & JSDoc Gates (RED -> GREEN)

- [x] 3.1 Implement `checks/gates/verify-node-next-types.ts` and `tests/checks/gates/verify-node-next-types.test.ts` (extensionless specifier fail, missing `.d.ts` fail, broken type fail, `.mjs`/`.mts`/`.d.mts` non-shipped ref fail, valid NodeNext pass).
- [x] 3.2 Implement `checks/gates/verify-export-jsdoc.ts` (`restrictedPackages` semantics) and `tests/checks/gates/verify-export-jsdoc.test.ts` (undocumented export fail, protocol slots pass, restricted internal exports pass/fail, unresolved `exports` target fail), and register both gates in `checks/gates/index.mjs` + `checks/README.md`.

## 4. Tests, Docs, Baselines, Independent Review & Two-Step Settlement

- [x] 4.1 Update host/client/CLI/release tests, `probes/e2e/dom-replay.mjs`, live docs, `checks/quality/coverage-baseline.json`, and `checks/test/suite-census.json`; add direct `lib/index.js` Loader tests and `BSIM_CLI_FORCE_LIB=1` tests.
- [x] 4.2 Complete independent `research` subagent review (`TS Lib Cutover Reviewer`) and run full verification (`pnpm build:pack`, deterministic rebuild hash diff, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard -- --base f48b7896`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, `pnpm run release:upgrade-smoke`, `pnpm run release:home-canary`), two-step settlement (`pnpm export-dist` -> commit -> `pnpm test:mutants --record-baseline` -> commit), and post-settlement clean `pnpm verify --strict-warnings`.

## 5. Sighting

- [x] 5.1 Real entry: `pnpm build:pack` produces deterministic `lib/{index,client,bsim-cli}.js` + `lib/types/**/*.d.ts` and bare `node` executes `scripts/bsim/cli.mjs` inside an isolated `dsh plugin add` installation (`pack-install` & `tests/entry/pack-install.entry.mjs`).
- [x] 5.2 Falsifier: verify `verify-node-next-types` fails on extensionless `.d.ts` specifiers & broken types, `verify-export-jsdoc` fails on undocumented public exports & unresolved exports, `verify-plugin-entry-exports` fails on extra exports or `default`, `pack-artifact` fails on tracked `lib/` or unexpected chunks, and `61/61` mutants kill cleanly.

## Delivery Record

- 外部行为: 产品包切换为编译后 gitignored `packages/bizsim-pack/lib/{index,bsim-cli,client}.js` + `lib/types/**/*.d.ts` 预编译分发；`scripts/bsim/cli.mjs` 在 `node_modules/` / 安装包 / `BSIM_CLI_FORCE_LIB=1` 下由裸 Node 执行编译产物 `lib/bsim-cli.js`（源码检出执行 `scripts/bsim/cli-main.ts`）；`packages/bizsim-pack/src/index.ts` 零 `export default` 并仅导出 `{ name, Config, apply }`（`verify-plugin-entry-exports` 零历史债务）；新增 `verify-node-next-types` 与 `verify-export-jsdoc` 门禁。
- 影响面: `packages/bizsim-pack/package.json`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/tsconfig.client.json`, `packages/bizsim-pack/tsdown.config.ts`, `packages/bizsim-pack/README.md`, packages/bizsim-pack/src/index.js, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/README.md`, `tools/README.md`, `tools/build/pack.ts`, `tools/build/client.mjs`, `tools/dev/gui.sh`, `tools/release/export-dist.mjs`, `checks/README.md`, `checks/gates/index.mjs`, `checks/gates/pack.mjs`, `checks/gates/hygiene.mjs`, `checks/gates/openspec.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/document-only.mjs`, `checks/gates/verify-node-next-types.ts`, `checks/gates/verify-export-jsdoc.ts`, `checks/release/artifact.mjs`, `checks/release/artifact-manifest.json`, `checks/release/profile-smoke.mjs`, `checks/release/tag-smoke.mjs`, `checks/release/upgrade-smoke.mjs`, `checks/quality/coverage-baseline.json`, `checks/quality/mjs-legacy-baseline.json`, `checks/quality/plugin-entry-exports.baseline.json`, `checks/mutants/baseline.json`, `checks/test/run.mjs`, `checks/test/suite-census.json`, `package.json`, `vitest.config.ts`, `.github/workflows/release-canary.yml`, `.oxlintrc.json`, `.oxlintrc.staged.json`, `docs/architecture/cockpit.md`, `docs/distribution/pack-conformance.md`, `docs/engineering/testing.md`, `openspec/rejected/cockpit.md`, `openspec/rejected/platform.md`, `probes/e2e/dom-replay.mjs`, `tests/README.md`, `tests/checks/README.md`, `tests/checks/gates/`, `tests/checks/release/`, `tests/checks/test/`, `tests/cli/`, `tests/contracts/`, `tests/helpers/`, `tests/hitl/`, `tests/installation/`, `tests/lib/`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: Node 24 `node_modules/` type-stripping / missing chunk or wrong `packRoot` / Cordis `unwrapExports` default leak / extensionless or broken `.d.ts` / tarball drift
- 选层理由: Bare-Node tarball installation (`pack-install`, `tests/entry/pack-install.entry.mjs`), external `NodeNext` `tsc` compilation, real Cordis `Loader` composition on `lib/index.js`, `vitest` whole-client runtime, and `dom-replay` Chrome geometry directly verify every shipped boundary without needing live model keys.
- 台阶: Step 1-4 (export guard, behavior specs, Cordis Loader lifecycle, compiled artifact bare-Node install)
- 实际跑了什么: `pnpm build:pack`（两连编 107 文件 SHA-256 完全一致）、`pnpm typecheck` PASS、`pnpm lint`（65 文件 0 warnings/0 errors）、`pnpm dup`（51 文件 0 clones）、`pnpm verify --strict-warnings`（29/29 gates 0 warnings PASS，含 `pack-artifact`、`pack-install`、`node-next-types`、`export-jsdoc`）、`pnpm test:coverage`（263 Node suites / 2520 cases + Vitest 23 suites / 317 cases，host 104 / client 43 覆盖率全绿）、`pnpm test:client:whole`（6 files / 41 passed）、`pnpm test:bilingual` PASS、`pnpm test:page` Chrome DOM PASS、`pnpm test:entry` PASS、`pnpm run release:upgrade-smoke` PASS、`pnpm run release:home-canary` PASS、`pnpm check:baseline-guard -- --base f48b7896` PASS、`pnpm test:mutants --record-baseline`（61/61 killed, 0 survivors）；结算提交链 `b6c70be4` -> `14b8cb90` -> `6a35e264` -> `a2d3145a`，`vendor/dsh/` 清洁。
- 证据坐标: `checks/gates/verify-node-next-types.ts`, `checks/gates/verify-export-jsdoc.ts`, `tests/checks/gates/verify-node-next-types.test.ts`, `tests/checks/gates/verify-export-jsdoc.test.ts`, `tests/contracts/host-exports.spec.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/contracts/dsh-host-contracts.spec.mjs`, `tests/cli/command-matrix.spec.mjs`, `tests/cli/resolver.e2e.mjs`, `tests/lib/host/host-directory.spec.mjs`, `tests/entry/pack-install.entry.mjs`
- 先红检查: `tests/checks/gates/verify-node-next-types.test.ts`（缺失 `.d.ts`、无扩展名相对导入与裸 `..`、引用未随包 `.mjs` 声明、Consumer `NodeNext` 下 `NonExistentType` 破损声明先红后绿）；`tests/checks/gates/verify-export-jsdoc.test.ts`（未加 JSDoc 的公开导出、缺失 `@param`/`@returns`、未映射的 `exports` 目标、TSX 导出未注释导出先红后绿）；`tests/checks/gates/ts-structural-guards.test.ts` 与 `checks/mutants/run.mjs`（61/61 全杀）全部先红后绿
- 未执行的检查: none

## Deviation Register

- `tools/release/export-dist.mjs:405`: escaped backticks inside the manual template literal (`14b8cb90`) before running `pnpm export-dist`.
- `checks/gates/verify-node-next-types.ts`: configured `skipLibCheck: false` and symlinked `@types/node` pnpm sibling dependencies (such as `undici-types`) inside the isolated consumer fixture so broken package `.d.ts` declarations (`TS2304`) fail RED instead of being masked by `skipLibCheck: true`.

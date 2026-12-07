# Proposal: ts-03b-pack-lib-distribution-cutover

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Node 24 enforces `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` whenever code inside `node_modules/` imports a `.ts` file, and `pack-install` (`checks/release/profile-smoke.mjs`) invokes `scripts/bsim/cli.mjs` inside an installed `node_modules/dsh-bizsim-pack/` directory under bare `node` (no `tsx`). Meanwhile `packages/bizsim-pack` currently exports uncompiled sources, tracks the generated client bundle in Git because `checks/release/artifact.mjs` requires every shipped non-default file to be in `git ls-files`, leaks `sessionDirectoryOf` from the host entry (`checks/quality/plugin-entry-exports.baseline.json`), and lacks `vendor/dsh` `verify-node-next-types` and `verify-export-jsdoc` gates. Moving the compiled `lib/` distribution cutover to Change 1 (`1/2`) before migrating the remaining 99 internal `.mjs` modules in Change 2 (`2/2`) unblocks bare-Node tarball execution, clears entry export debt, removes build outputs from Git, and locks consumer `.d.ts` + JSDoc contracts in one atomic protected cutover.

## 可观察断言

- 入口: `pnpm build:pack && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- 看到: `packages/bizsim-pack/lib/` holds compiled `lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, and `lib/types/**/*.d.ts` (gitignored), no generated client bundle or `lib/` output is tracked in Git, `packages/bizsim-pack/src/index.ts` exports strictly `{ name, Config, apply }` with zero `verify-plugin-entry-exports` debt, `scripts/bsim/cli.mjs` forwards installed/forced runs to `lib/bsim-cli.js` and checkout runs to `scripts/bsim/cli-main.ts`, `verify-node-next-types` and `verify-export-jsdoc` pass in `pnpm verify`, and isolated bare-`node` tarball installation (`pack-install`, `tests/entry/pack-install.entry.mjs`) boots and runs cleanly.
- 反例: Adding an extra export or `export default` to `packages/bizsim-pack/src/index.ts` fails `verify-plugin-entry-exports`; leaving an extensionless relative import or missing JSDoc on a public export fails `verify-node-next-types` / `verify-export-jsdoc`; tracking build artifacts or shipping `src/**` / unexpected `lib/` chunks fails `hygiene` / `pack-artifact`; importing `.ts` from installed `scripts/bsim/cli.mjs` fails `pack-install` under bare `node`.

## What Changes

- Migrate the legacy JS host entry to strict erasable `packages/bizsim-pack/src/index.ts`, move `effectiveWorkingDirOf` and `sessionDirectoryOf` into `packages/bizsim-pack/src/host/workspace.mjs`, and clear `checks/quality/plugin-entry-exports.baseline.json` to `{}` (zero debt, zero `export default` per `R-008`).
- Make `packRoot()` in `packages/bizsim-pack/src/lib/paths.mjs` resolve upward to the package manifest root so it behaves identically across source layout and bundled `lib/index.js` / `lib/bsim-cli.js`.
- Split CLI orchestration into `packages/bizsim-pack/scripts/bsim/cli-main.ts` and shrink `packages/bizsim-pack/scripts/bsim/cli.mjs` into a dual-mode forwarding shell (executing compiled `lib/bsim-cli.js` inside `node_modules/`, when `cli-main.ts` is absent, or when `BSIM_CLI_FORCE_LIB=1`; executing live `cli-main.ts` in checkout so V8 coverage and mutants remain live).
- Configure two-stage deterministic build (`tools/build/pack.ts` + `packages/bizsim-pack/tsdown.config.ts` with two independent single-entry configs producing `lib/index.js` and `lib/bsim-cli.js`, plus `tools/build/client.mjs` targeting `packages/bizsim-pack/lib/client.js`, and `tsc -b packages/bizsim-pack` emitting `lib/types/**/*.d.ts`).
- Remove the generated browser bundle from Git, enforce gitignored `packages/bizsim-pack/lib/` in `checks/gates/hygiene.mjs`, cut over `packages/bizsim-pack/package.json` (`main`, `types`, `exports`, `files`), `packages/bizsim-pack/src/lib/pack-id.mjs` (`lib/` + `scripts/`), `checks/release/artifact.mjs` (static tracked assets + explicit built-artifact allowlist), `checks/gates/pack.mjs`, `tools/release/export-dist.mjs`, `tools/dev/gui.sh`, `.github/workflows/release-canary.yml`, `.oxlintrc*.json`, and `checks/quality/mjs-legacy-baseline.json`.
- Register `checks/gates/verify-node-next-types.ts` and `checks/gates/verify-export-jsdoc.ts` (`restrictedPackages` semantics) in `checks/gates/index.mjs` and `checks/README.md`, with RED->GREEN test suites under `tests/checks/gates/`.
- Update affected specs, host/CLI/client tests, probes, and docs (`platform/distribution`, `platform/host-boundary`), settle release manifest & `61/61` mutant baseline, and pass bare-Node tarball install verification.
- 明确不做：不迁移剩余 99 个内部 `.mjs` 模块（`src/host/`、`src/hitl/`、`src/cockpit/`、`src/lib/`、`scripts/bsim/` 内部子模块）、不退役 `checks/types/dsh-host-bridge.d.ts`、不清理产品包 10 处克隆（全部留待 Issue 3 第 2/2 变更 `ts-03a-pack-host-lib-and-cli-core` 完成）；绝不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: Cut over tarball artifact surface, built `lib/` outputs out of Git, `pack.mjs`/`artifact.mjs`/`export-dist.mjs` build-before-pack contract, `behaviorDigest` tuple over `lib/`, and add `verify-node-next-types` & `verify-export-jsdoc` verification gates.
- `platform/host-boundary`: Move host entry contract to `packages/bizsim-pack/src/index.ts` (compiled `lib/index.js`) exporting strictly named `{ name, Config, apply }` with `sessionDirectoryOf` sunk into internal host modules.

## Impact

- Owner files: `packages/bizsim-pack/package.json`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/tsdown.config.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `tools/build/pack.ts`, `tools/build/client.mjs`, `tools/release/export-dist.mjs`, `tools/dev/gui.sh`, `checks/gates/{pack,hygiene,openspec,docs-links,document-only,index}.mjs`, `checks/gates/{verify-node-next-types,verify-export-jsdoc}.ts`, `checks/release/{artifact,tag-smoke,artifact-manifest.json}`, `checks/quality/{plugin-entry-exports.baseline,mjs-legacy-baseline,coverage-baseline}.json`, `checks/test/run.mjs`, `checks/mutants/`, `.github/workflows/release-canary.yml`, `tests/`, `probes/`, `docs/`, `openspec/specs/platform/{distribution,host-boundary}/spec.md`, `_dist/安装手册.md`
- Compatibility: Package runtime dependencies remain empty (`R-003`), host Cordis entry keeps `{ name, Config, apply }` with zero `default` (`R-008`), CLI `bsim --which` continues reporting `scripts/bsim/cli.mjs`, and compiled `lib/` artifacts run under bare Node 24 inside `node_modules/`.
- Acceptance: `pnpm build:pack`, deterministic rebuild hash check, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard -- --base f48b7896`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test:entry`, `pnpm run release:upgrade-smoke`, `pnpm run release:home-canary`, and `pnpm test:mutants` (`61/61`) all PASS with `vendor/dsh/` clean.

## Decomposition

- source_issue: `2026-12-07-ts-03-pack-host-lib-and-lib-distribution`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Change 1 (`1/2`, `class: protected`) establishes the compiled `lib/` build and tarball distribution cutover, entry export zeroing, and dual-mode CLI shell first because Node 24 rejects `.ts` imports under `node_modules/` during `pack-install`; Change 2 (`2/2`, `class: contract`) migrates the remaining 99 internal `.mjs` files to strict `.ts`, retires `checks/types/dsh-host-bridge.d.ts`, and eliminates all 10 clones.
- not_split_because: Removing build outputs from Git, updating `package.json` `main`/`exports`/`files`, switching `artifact.mjs` & `pack-id.mjs` (`behaviorDigest`), upgrading `pack.mjs` & `export-dist.mjs`, and turning on `verify-node-next-types` / `verify-export-jsdoc` form one indivisible distribution-surface cutover (`class: protected`).
- landing_order: `1/2 ts-03b-pack-lib-distribution-cutover -> 2/2 ts-03a-pack-host-lib-and-cli-core`

## Change Focus

- primary owner: `packages/bizsim-pack/` distribution & build boundary (`package.json`, `tsdown.config.ts`, `tools/build/`, `checks/release/`, `checks/gates/`)
- seam: distribution
- bounded question: How to cut `packages/bizsim-pack` over from Git-tracked client bundle and unbundled source-mode exports to gitignored compiled `lib/` outputs (`index.js`, `bsim-cli.js`, `client.js`, `lib/types/`) consumable under bare Node 24 `node_modules/` and strict `NodeNext` TypeScript while keeping V8 source coverage, `61/61` mutants, and host Loader behavior intact?
- adjacent contracts: `platform/distribution`, `platform/host-boundary`, `docs/distribution/contract.md`, `CHARTER.md`
- evidence seam: `pnpm build:pack && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:entry`
- not in scope: Migration of remaining 99 internal `.mjs` modules (`src/host/`, `src/hitl/`, `src/cockpit/`, `src/lib/`, `scripts/bsim/` internals), retirement of `checks/types/dsh-host-bridge.d.ts`, elimination of 10 clones (deferred to `2/2 ts-03a-pack-host-lib-and-cli-core`)
- triggered policies: `docs/engineering/code-discipline.md`, `docs/distribution/contract.md`, `docs/distribution/release.md`

## Approval

- approver: human: user
- date: 2026-12-08
- decision: approved
- conditions: Execute the pre-authorized distribution cutover (`ts-03b` `1/2`) removing generated build outputs from Git, shipping compiled `lib/` entries via `tsc -b` + `tsdown` + `rolldown`, zeroing `verify-plugin-entry-exports`, adding `verify-node-next-types` and `verify-export-jsdoc`, verifying bare-Node isolated tarball install + `61/61` mutants + non-relaxing baselines, with zero `vendor/dsh/` edits.
- rejected_impact: R-001, R-002, R-003, R-008, R-011, R-012, R-030, R-043, R-049, R-053

## Routing

- class: protected
- single home: `packages/bizsim-pack/package.json` & `checks/release/artifact.mjs` & `openspec/specs/platform/distribution/spec.md`
- discovery entry: `pnpm build:pack && pnpm verify --strict-warnings`
- earliest capture layer: `pack`, `pack-artifact`, `pack-install`, `verify-node-next-types`, `verify-export-jsdoc`, and `verify-plugin-entry-exports`

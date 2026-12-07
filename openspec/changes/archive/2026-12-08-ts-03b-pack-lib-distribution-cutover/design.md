# Design

## Context

- Checked rejected: `R-001`, `R-002`, `R-003`, `R-004`, `R-006`, `R-007`, `R-008`, `R-009`, `R-010`, `R-011`, `R-012`, `R-013`, `R-059` (`platform`), `R-030`, `R-049`, `R-053` (`repo`), `R-043` (`cockpit`).
- Active triggers (`openspec/triggers.md`): `T-020`, `T-021` (kept active, out of scope).
- Platform constraint empirically verified on Node 24: `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` blocks loading `.ts` inside `node_modules/`. Because `pack-install` (`checks/release/profile-smoke.mjs`) installs the packed tarball into `<home>/profiles/bizsim/node_modules/dsh-bizsim-pack/` and invokes bare `node` on `scripts/bsim/cli.mjs`, the compiled `lib/` cutover (`ts-03b`, `1/2`) must land before migrating the remaining 99 `.mjs` modules (`ts-03a`, `2/2`).

## Goals / Non-Goals

- Goals:
  - Compile host entry (`lib/index.js`), CLI core (`lib/bsim-cli.js`), browser client (`lib/client.js`), and declarations (`lib/types/**/*.d.ts`) deterministically into gitignored `packages/bizsim-pack/lib/` without multi-entry shared chunks.
  - Keep `scripts/bsim/cli.mjs` working seamlessly both when installed inside `node_modules/` (via bare Node over bundled `lib/bsim-cli.js`) and in a git checkout (via live `./cli-main.ts` so source coverage and `61/61` mutants stay live).
  - Sink `sessionDirectoryOf` into `packages/bizsim-pack/src/host/workspace.mjs` so `packages/bizsim-pack/src/index.ts` exports strictly `{ name, Config, apply }` with zero `verify-plugin-entry-exports` debt.
  - Remove generated build artifacts from Git and upgrade `artifact.mjs`, `pack.mjs`, `pack-id.mjs`, `hygiene.mjs`, `export-dist.mjs`, and `platform/{distribution,host-boundary}` specs in one atomic cutover.
  - Add `verify-node-next-types` and `verify-export-jsdoc` (`restrictedPackages` semantics) to `pnpm verify` with RED->GREEN tests.
- Non-Goals:
  - Migrating remaining 99 internal `.mjs` modules (`src/host/`, `src/hitl/`, `src/cockpit/`, `src/lib/`, `scripts/bsim/` internals), retiring `checks/types/dsh-host-bridge.d.ts`, or eliminating 10 `.jscpd.json` clones (all scoped to `2/2 ts-03a-pack-host-lib-and-cli-core`).
  - Any modification to `vendor/dsh/` (`R-001`) or addition of runtime `dependencies` (`R-003`).

## Decisions

1. **Bundle-safe `packRoot()`**:
   - Previously `packRoot()` assumed depth 2 from `src/lib/paths.mjs` (`path.resolve(..., '../..')`), which resolves to the parent directory when bundled into `lib/index.js` or `lib/bsim-cli.js` (depth 1).
   - Change `packRoot()` / `resolvePackRoot()` to walk upward from `path.dirname(fileURLToPath(import.meta.url))` (bounded 5 levels) until it locates the nearest ancestor carrying `cordis.patch.yml` and `package.json` (or fallback `../..`), caching once in `packRoot()`. Works identically in `src/lib/`, `lib/index.js`, `lib/bsim-cli.js`, installed `node_modules/`, and copied pack fixtures (`tests/lib/case/pack-id.spec.mjs`).
2. **Host Entry Separation & Zero-Debt Exports**:
   - Move `effectiveWorkingDirOf` and `sessionDirectoryOf` into `packages/bizsim-pack/src/host/workspace.mjs`; migrate `packages/bizsim-pack/src/index.ts` exporting strictly `{ name, Config, apply }` plus documented type interfaces (no runtime helper leakage, no `export default`).
   - Clear `checks/quality/plugin-entry-exports.baseline.json` to `{}`.
   - Keep `Config['~standard'].validate` self-contained without third-party dependencies (`R-003`).
3. **Dual-Mode Thin CLI Wrapper (`scripts/bsim/cli.mjs` + `scripts/bsim/cli-main.ts`)**:
   - Move `COMMANDS`, `HELP`, `isHelpRequest`, and `main` into `scripts/bsim/cli-main.ts`. Have `--which` compute the CLI path via `path.join(packRoot(), 'scripts/bsim/cli.mjs')` so both modes report the stable CLI entrypoint.
   - `scripts/bsim/cli.mjs` selects `../../lib/bsim-cli.js` when running under `node_modules/`, when `cli-main.ts` does not exist on disk (tarball install), or when `BSIM_CLI_FORCE_LIB === '1'`; otherwise it loads `./cli-main.ts` in source checkouts.
4. **Two-Stage Single-Entry Pack Build (`tools/build/pack.ts`)**:
   - `tsconfig.host.json` temporarily includes `src/**/*.mjs` and `scripts/**/*.mjs` (alongside `src/**/*.ts`, `scripts/**/*.ts`, `host-env.d.ts`, `typeRoots: ["../../node_modules/@types"]`, `declarationMap: false`) until `ts-03a` finishes converting `.mjs` -> `.ts`.
   - `packages/bizsim-pack/tsdown.config.ts` exports an array of TWO independent single-entry configs (`index: src/index.ts` and `'bsim-cli': scripts/bsim/cli-main.ts`, `format: ['esm']`, `platform: 'node'`, `target: 'es2024'`, `dts: false`, `clean: false`, `deps: { neverBundle: [/^@deepseek-ai\//], alwaysBundle: ... }`) so tsdown never emits hash-named shared chunks.
   - `tools/build/client.mjs` outputs `packages/bizsim-pack/lib/client.js` (keeping `rolldown` + `lightningcss` CSS Modules + `window.__ModuleLoader__.load`, matching `R-043`).
   - `tools/build/pack.ts` cleans stale build outputs, runs `tsc -b packages/bizsim-pack`, builds `tsdown` node entries, builds `lib/client.js`, and fails closed if any unexpected file or `export default` appears in `lib/`.
5. **Tarball Surface, Identity & Clean-Build Gates**:
   - `artifact.mjs` validates built `lib/` entries against a strict allowlist (`lib/index.js`, `lib/client.js`, `lib/bsim-cli.js`, `lib/types/**/*.d.ts`) that MUST NOT be in `git ls-files`, while non-`lib/` files MUST match `git ls-files` and `isDeclaredSurface` (with `src/**`, `client/**`, and internal `scripts/bsim/**` forbidden in the tarball).
   - `pack-id.mjs` tracks `['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scaffold', 'scripts']` filtered through `shippedFiles`, keeping `behaviorDigest` strictly aligned with the shipped tarball (`R-011`).
   - `verify-node-next-types.ts` and `verify-export-jsdoc.ts` align with `vendor/dsh/scripts/` semantics (`restrictedPackages` inspects only `manifest.exports` when `./src/*` is not exported) and run after `static-shapes` (`tsc -b`) in `GATE_LIST`.

## Alternatives

- Landing `ts-03a` (migrating all 99 `.mjs` files to `.ts`) before `ts-03b` (`lib/` distribution): rejected after empirical Node 24 testing proved `node_modules/**/*.ts` throws `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` when `pack-install` runs installed `scripts/bsim/cli.mjs` in bare Node.
- Multi-entry single `tsdown` build or shipping unbundled `.mjs` beside `lib/`: rejected because shared chunks break exact `package.json#files` allowlists (`vendor/dsh` `staticLinked` rationale) and shipping `.mjs` duplicates source inside tarballs.
- Promote to openspec/rejected/: no (existing `R-003`, `R-008`, `R-011`, `R-043`, `R-049`, `R-053` already capture the durable boundaries)

## Risks / Trade-offs

- **Typecheck & verify dependency order**: `verify-node-next-types` requires `lib/types/` to exist. Placing `verify-node-next-types` after `static-shapes` (which runs `tsc -b packages/bizsim-pack`) ensures `verify` / `verify:fast` produce declarations automatically; CI jobs (`dom-smoke`, `whole-client`, `dsh-page`, `keyless`) explicitly run `pnpm build:pack` upfront.
- **Test & mutant import seams**: Existing tests that assert on live source behavior (`tests/contracts/host-exports.spec.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/cli/*`) or check mutants import source (`src/index.ts`, `cli.mjs` -> `cli-main.ts`) while compiled-artifact coverage is verified explicitly via `BSIM_CLI_FORCE_LIB=1`, direct `lib/index.js` loader tests, and `pack-install` bare-Node smoke.

## Migration Plan

1. Move `sessionDirectoryOf` out of host entry, migrate `src/index.ts`, make `packRoot()` bundle-safe, and split `cli.mjs` / `cli-main.ts`.
2. Land `tsdown.config.ts`, `tools/build/pack.ts`, and `tools/build/client.mjs` (`lib/client.js`).
3. Remove old tracked client bundle, update `package.json`, specs, gates, tools, tests, docs, and baselines.
4. Run full verification + independent review + two-step clean settlement (`pnpm export-dist` then `pnpm test:mutants --record-baseline`).

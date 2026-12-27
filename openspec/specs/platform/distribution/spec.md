# platform/distribution Specification

## Purpose

Define BizSim's single publishable package manifest, bounded host compatibility range, reproducible data-free tarball, DSH-native install surface, handoff manual, pack identity digest, and market index. Excludes local CLI deployment workflows (`platform/deployment`) and model-visible preset/skill orchestration (`agent/orchestration`).

## Requirements

### Requirement: The pack manifest declares publishable metadata and bounded host compatibility

`packages/bizsim-pack/package.json` SHALL declare publishable metadata (no `private`, `bin`, or `dsh.compatibility.dshReleases`), `engines.dsh` as `>=0.3.0-rc.4 <0.4.0-0`, and `engines.node` as `^24.22.3 || >=26.13.1`. `peerDependencies` and root `devDependencies` SHALL mirror mounted `@deepseek-ai/*` patches and `dsh.client.inject` while excluding `experimental-*agent-team*` and all packages under `vendor/dsh/packages/experimental/` across manifests, patches, and client fields.

#### Scenario: Publishable manifest, bounded range, and exact dependency mirroring

- **WHEN** the pack manifest is checked for publishability, engine range, and host package mirroring
- **THEN** `npm publish --dry-run` needs no auto-corrections, `engines.dsh` equals `>=0.3.0-rc.4 <0.4.0-0` with an upper bound, `engines.node` equals `^24.22.3 || >=26.13.1`, no `bin` or `dsh.compatibility.dshReleases` is declared, and `peerDependencies` / root `devDependencies` match declared host patches and client injections with zero experimental packages

#### Scenario: Missing upper bound, package bin, or dependency drift fails verification

- **WHEN** `engines.dsh` omits the upper bound or drifts from this spec, `bin` is declared, or a mounted `@deepseek-ai/*` package is missing from `peerDependencies`
- **THEN** verification fails naming the offending field or package

#### Scenario: Experimental package leakage or empty experimental corpus fails verification

- **WHEN** any package dynamically discovered in `vendor/dsh/packages/experimental/*/package.json` (including packages without `experimental` in their name) appears in `packages/bizsim-pack/package.json` (`dependencies`, `optionalDependencies`, `devDependencies`, `peerDependencies`), `dsh.bundle.patch`, `dsh.client.inject`/`external`, or root `package.json`, or the experimental corpus is missing/empty
- **THEN** verification fails naming the offending manifest section, patch, or package without false-positiving on YAML comments or block-scalar prompt prose

### Requirement: The release artifact is reproducible, data-free, and single-owned

`pnpm pack` SHALL emit one tarball matching `shippedFiles` (`packages/bizsim-pack/src/lib/pack-id.ts`). The tarball SHALL carry built `lib/index.js`, `lib/client.js`, `lib/bsim-cli.js`, and `lib/types/**/*.d.ts` (never tracked in Git) plus tracked runtime assets, while excluding `src/**`, internal `scripts/bsim/`, `client/**`, `runs/`, and extra `lib/` chunks. Consumers SHALL verify `NodeNext` `.d.ts` resolution and export JSDoc.

#### Scenario: Clean artifact matches single shipped-file owner and rejects residue

- **WHEN** `pnpm build:pack` and `pnpm pack` execute and the tarball is audited against `shippedFiles`, `git ls-files`, and the built-artifact allowlist
- **THEN** static shipped files match tracked sources, built `lib/` entries match the allowlist without Git tracking or extra chunks, `src/**` build inputs and internal `scripts/bsim/` modules are excluded, `verify-node-next-types` and `verify-export-jsdoc` pass, and any `runs/` residue, `src/**` module, or repo-checkout path in a shipped doc fails verification

### Requirement: Profiles install and activate the release artifact cleanly

Installing the tarball into a clean or existing DSH `web` profile via `dsh plugin --profile <p> add file:<tarball>` SHALL activate BizSim presets and `bizsim-hitl-answerer`, SHALL NOT insert `agent-team`/`tool-agent-team` rows from the pack or allow `@deepseek-ai/dsh-experimental-agent-team-profile`, SHALL disable `ui-agent-team` by bundle base, and SHALL NOT write `~/.dsh` or delete existing cases on uninstall.

#### Scenario: Fresh and existing profile install smoke

- **WHEN** the tarball is installed into an isolated temporary home and profile (clean or with other bundles)
- **THEN** `--dump-config` contains BizSim rows with `ui-agent-team` disabled and zero experimental `agent-team-profile` conflict, `~/.dsh` is untouched, and removing the plugin preserves existing case directories

### Requirement: Release handoff manual and carriers derive volatile facts from one source

`_dist/` SHALL track only `安装手册.md` (tarball gitignored). `pnpm export-dist`
SHALL generate it from `tools/release/manual-facts.ts` with zero hardcoded
volatile facts. Hand-edited carriers (`README.md`, `CHANGELOG.md`,
`docs/distribution/*`) SHALL match the artifact the pack actually ships: its
`lib/` form, the changelog it contains, its hidden-row set, its last tagged
release, and every CLI command or value it prints.

#### Scenario: Generated manual, hand-edited carriers, and troubleshooting stay aligned

- **WHEN** `pnpm export-dist` and release verification run after a version change
- **THEN** `_dist/安装手册.md` matches the tarball SHA-256 and manifest facts, hand-edited carriers match the pack version, and any stale digest, version lag, or invalid CLI flag fails verification

#### Scenario: Printed install, repair, and uninstall steps run as printed

- **WHEN** a reader runs the manual's uninstall, the pack README's doctor check,
  or the run book's `digest`/`calc` lines exactly as printed
- **THEN** each command carries the flags/paths it needs, the tarball file list
  matches the stated form, the hidden-row count equals the shipped patch, the
  last tagged release is the real tag, and no page names a UI label the client
  does not render

### Requirement: Pack identity records behavior and assets separately as one tuple

`packIdentity` SHALL compute deterministic `digest`, `behaviorDigest` (`package.json`, `cordis.patch.yml`, `lib/`, `presets/`, `scripts/`), and `assetsDigest` (`scaffold/`) strictly over `shippedFiles` (including dotfiles, excluding `src/**` and unshipped `scripts/bsim/` build inputs). A case SHALL match the running pack only when the full tuple (`name`, `version`, selected digest, and `assetsDigest`) matches, unless explicitly accepted via `bsim accept-pack`.

#### Scenario: Behavior vs asset digests move independently and full tuple guards mismatch

- **WHEN** `scaffold/` changes versus `presets/`/`lib/`/`scripts/bsim/cli.mjs` changes, or unshipped `src/` files change without rebuilding `lib/`
- **THEN** `scaffold/` moves only `assetsDigest`/`digest`, `presets/` or compiled `lib/` moves `behaviorDigest`/`digest`, unshipped build inputs move nothing until rebuilt, and any tuple mismatch fails the pack gate until accepted

### Requirement: Market index validates against the pinned host and matches the manifest

`tsx tools/release/market-index.ts --published-at <seconds>` SHALL generate a format-1 index from the manifest and bilingual `locale/{en,zh}.json` metadata copying `engines.dsh` unchanged and resolving install target `name@version` under the host's `parseMarketIndex`. When `market-index.json` exists in the repository, verification SHALL require it to match the current manifest version and `engines.dsh`; when absent before first publish, verification SHALL accept it.

#### Scenario: Generated index parses under pinned host and stale index fails

- **WHEN** the market index is generated with an integer publish time, or when a committed `market-index.json` lags the manifest version or `engines.dsh`
- **THEN** the generated index parses cleanly in both locales, while a missing `engines.dsh` or stale committed index fails verification

### Requirement: The install surface is the host's own

The pack README and generated manual SHALL open their install instructions with the three native DSH commands (`web` profile init, `dsh plugin --profile <p> add <spec>`, `dsh --profile <p>`), present `bsim setup` as optional and record-only, invoke the data CLI via its pack script or run-local resolver (never as an installed bin), and accurately describe market-index availability.

#### Scenario: Install docs open with native host triplet

- **WHEN** a reader opens the pack README or generated manual install section
- **THEN** the first code block is the three host commands with no `bsim` bin invocation and `bsim setup` marked optional

### Requirement: The repository states the distribution contract

The repository SHALL maintain one distribution contract page (`docs/distribution/contract.md`) naming all six Harness distribution axes (runtime, profile, patch layer, app surface, Harness home and data, lifecycle) with each axis's owner, DSH mechanism, read-back, and missing-axis symptom, distinguishing distributor, release artifact, and profile composition.

#### Scenario: Six distribution axes stay complete

- **WHEN** the distribution contract page is verified
- **THEN** all six axes have non-empty owners, mechanisms, read-backs, and missing-axis symptoms

### Requirement: Bundled specimens track current RUN_SCHEMA_VERSION and pass all specimen gates

The pack verification gate SHALL verify that `packages/bizsim-pack/specimens/` is a real readable directory containing at least one bundled specimen, and that every entry passes `resolveBundledSpecimen` (`session_id: null`, symlink containment, and all 14 `SPECIMEN_GATES`) with `state.run_schema_version` equal to the current `RUN_SCHEMA_VERSION`.

#### Scenario: Bundled specimen at current schema passes and stale or invalid specimen fails

- **WHEN** `checkPack` runs against a pack root whose `specimens/` contains a clean `v14` specimen (`session_id: null`), or when `state.run_schema_version` is downgraded to `12`, `session_id` is non-null, or `specimens/` is missing or symlinked
- **THEN** the clean current-schema specimen passes, while the downgraded version, leaked `session_id`, and missing or symlinked `specimens/` each fail `checkPack` with an explicit error

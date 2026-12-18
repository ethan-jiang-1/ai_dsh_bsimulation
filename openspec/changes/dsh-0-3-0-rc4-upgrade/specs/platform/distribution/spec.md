# platform/distribution Delta Specification

## MODIFIED Requirements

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

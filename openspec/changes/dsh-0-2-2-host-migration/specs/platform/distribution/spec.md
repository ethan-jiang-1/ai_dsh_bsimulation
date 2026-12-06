# platform/distribution Delta Specification

## MODIFIED Requirements

### Requirement: The pack manifest declares publishable metadata and bounded host compatibility

`packages/bizsim-pack/package.json` SHALL declare publishable metadata (no `private`, no `bin`, no `dsh.compatibility.dshReleases`), `engines.dsh` as `>=0.2.2-rc.5 <0.3.0` (bounded below the next untested host minor), and `engines.node` as `>=24.9.0`. `peerDependencies` and root `devDependencies` SHALL mirror mounted `@deepseek-ai/*` patches and `dsh.client.inject` while excluding `experimental-*agent-team*`.

#### Scenario: Publishable manifest, bounded range, and exact dependency mirroring

- **WHEN** the pack manifest is checked for publishability, engine range, and host package mirroring
- **THEN** `npm publish --dry-run` needs no auto-corrections, `engines.dsh` equals `>=0.2.2-rc.5 <0.3.0` with an upper bound, `engines.node` equals `>=24.9.0`, no `bin` or `dsh.compatibility.dshReleases` is declared, and `peerDependencies` / root `devDependencies` match declared host patches and client injections

#### Scenario: Missing upper bound, package bin, or dependency drift fails verification

- **WHEN** `engines.dsh` omits the upper bound or drifts from this spec, `bin` is declared, or a mounted `@deepseek-ai/*` package is missing from `peerDependencies`
- **THEN** verification fails naming the offending field or package

### Requirement: Profiles install and activate the release artifact cleanly

Installing the tarball into a clean or existing DSH `web` profile via `dsh plugin --profile <p> add file:<tarball>` SHALL activate BizSim presets and `bizsim-hitl-answerer`, SHALL NOT insert `agent-team`/`tool-agent-team` rows from the pack or allow `@deepseek-ai/dsh-experimental-agent-team-profile`, SHALL disable `ui-agent-team` by bundle base, and SHALL NOT write `~/.dsh` or delete existing cases on uninstall.

#### Scenario: Fresh and existing profile install smoke

- **WHEN** the tarball is installed into an isolated temporary home and profile (clean or with other bundles)
- **THEN** `--dump-config` contains BizSim rows with `ui-agent-team` disabled and zero experimental `agent-team-profile` conflict, `~/.dsh` is untouched, and removing the plugin preserves existing case directories

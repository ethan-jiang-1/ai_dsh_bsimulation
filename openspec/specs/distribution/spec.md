# distribution Specification

## Purpose
Define the pack's release artifact, its host compatibility, and the install
surface that lets another person reproduce a DSH profile from one artifact.

## Requirements

### Requirement: The pack manifest declares host compatibility and publish metadata

The pack SHALL declare `engines.dsh` as its only host compatibility range, plus
`license`, `repository`, and a `files` surface that includes the client, cockpit,
HITL host half, presets, workspace, scripts, and `cordis.patch.yml`. It SHALL NOT
declare `dsh.compatibility.dshReleases` as a second compatibility source.

#### Scenario: A release manifest

- **WHEN** the pack manifest is read
- **THEN** `engines.dsh` includes the pinned `0.2.1-rc.2` release, `license` and
  `repository` are present, and the declared files cover the runtime surface

#### Scenario: A second compatibility source

- **WHEN** the manifest still declares `dsh.compatibility.dshReleases`
- **THEN** `pnpm verify` fails naming the field, because the host does not read it

#### Scenario: A missing metadata field

- **WHEN** `license`, `repository`, or `engines.dsh` is removed
- **THEN** `pnpm verify` fails naming the missing field

### Requirement: The release artifact is reproducible and data-free

`pnpm pack` SHALL produce one tarball whose file list is the declared surface
and SHALL NOT contain case data, `runs/`, `runtime/`, `node_modules`, another
tarball, or an undeclared top-level file. The tarball SHALL contain the prebuilt
client, the cockpit/HITL host half, every preset skill, and the run templates.

#### Scenario: A current artifact

- **WHEN** the release checker packs the current tree
- **THEN** it finds `src/client/client.js`, `src/cockpit/routes.mjs`,
  `src/hitl/answers.mjs`, `presets/lead/skills/*`, and
  `workspace/templates/run/state.json`

#### Scenario: Case residue

- **WHEN** a staged copy contains `runs/case-x/state.json` or a stale `.tgz`
- **THEN** the release checker fails naming the residue

#### Scenario: A missing client

- **WHEN** `src/client/client.js` is removed from the staged tree
- **THEN** the release checker fails instead of reporting a valid artifact

### Requirement: A clean profile installs the release artifact

A keyless smoke SHALL create a temporary `DSH_HOME`, initialize a `web` profile,
install the tarball with `dsh plugin --profile <p> add file:<tarball>`, and SHALL
assert that `--dump-config` contains the BizSim preset rows, `agent-team`,
`tool-agent-team`, and `bizsim-hitl-answerer`. It SHALL NOT write the global
home or bind a port.

#### Scenario: Fresh install

- **WHEN** the smoke runs against a new temporary home and profile
- **THEN** the composed config contains the BizSim rows and the install exits 0

#### Scenario: Missing row

- **WHEN** the pack's patch omits `bizsim-hitl-answerer`
- **THEN** the smoke fails naming the missing row

#### Scenario: Global home

- **WHEN** the smoke would resolve `DSH_HOME` to the user's `~/.dsh`
- **THEN** it refuses before installing

### Requirement: Installation into an existing profile is explicit

`bsim doctor --profile <p>` SHALL read the named profile and the installed pack
and SHALL report: the pack version, the one-of-two Agent Teams composition, and
any missing pack row. A clean profile SHALL exit 0; a conflict or missing row
SHALL exit non-zero with the reason. Install, upgrade, and uninstall SHALL be
documented, and uninstall SHALL NOT delete a case.

#### Scenario: A clean profile

- **WHEN** the profile has the pack and no vendor Agent Teams profile
- **THEN** `bsim doctor --profile <p>` exits 0 and names the pack version

#### Scenario: One-of-two conflict

- **WHEN** the profile also selects
  `@deepseek-ai/dsh-experimental-agent-team-profile`
- **THEN** the doctor exits non-zero and names the duplicate layer

#### Scenario: Uninstall keeps cases

- **WHEN** the pack is removed from the profile
- **THEN** the profile rows disappear and an existing case directory still
  opens read-only with `bsim status`

### Requirement: The repository exposes one generated handoff directory

The repository SHALL provide `_dist/` containing the current release tarball and
a generated `安装手册.md`. The tarball SHALL be ignored by Git and the manual
SHALL be tracked. The manual's version, tarball-name, and DSH-baseline rows
SHALL match `packages/bizsim-pack/package.json` and
`vendor/MANIFEST.json#tag`. `pnpm export-dist` SHALL regenerate both from those
sources, and `pnpm verify` SHALL reject a missing/drifted manual or any other
tracked file under `_dist/`.

#### Scenario: A fresh export

- **WHEN** `pnpm export-dist` runs
- **THEN** `_dist/` contains `dsh-bizsim-pack-<version>.tgz` and
  `安装手册.md`, and the tarball is ignored while the manual is tracked

#### Scenario: A drifted manual

- **WHEN** the manual's version, tarball name, or baseline row differs from the
  manifest or vendor pin
- **THEN** `pnpm verify` fails and names the row and the `pnpm export-dist`
  remedy

#### Scenario: An extra tracked file

- **WHEN** a file other than `_dist/安装手册.md` is tracked under `_dist/`
- **THEN** `pnpm verify` fails

#### Scenario: Missing manual

- **WHEN** `_dist/安装手册.md` is absent
- **THEN** `pnpm verify` fails with the export command, rather than silently
  treating the handoff as valid

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose the existing full `digest` plus a `behaviorDigest`
over `package.json`, `cordis.patch.yml`, `presets/`, `src/`, and `scripts/`, and
an `assetsDigest` over `workspace/`. A change under `workspace/` SHALL move the
assets and full digests but not the behavior digest. A change under `presets/`,
`src/`, or `scripts/` SHALL move the behavior digest.

#### Scenario: A workspace-only change

- **WHEN** a file under `workspace/` changes
- **THEN** `digest` and `assetsDigest` move and `behaviorDigest` does not

#### Scenario: A behavior change

- **WHEN** a skill under `presets/` changes
- **THEN** `behaviorDigest` and `digest` move

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical

# Spec Delta — distribution

## MODIFIED Requirements

### Requirement: The pack manifest declares host compatibility and publish metadata

The pack SHALL declare `engines.dsh` as its only host compatibility range, plus
`license`, `repository`, and a `files` surface that includes the client, cockpit,
HITL host half, presets, scaffold, scripts, and `cordis.patch.yml`. It SHALL NOT
declare `dsh.compatibility.dshReleases` as a second compatibility source.

#### Scenario: A release manifest

- **WHEN** the pack manifest is read
- **THEN** `engines.dsh` includes the pinned `0.2.1-rc.5` release, `license` and
  `repository` are present, and the declared files cover the runtime surface

#### Scenario: A second compatibility source

- **WHEN** the manifest still declares `dsh.compatibility.dshReleases`
- **THEN** `pnpm verify` fails naming the field, because the host does not read it

#### Scenario: A missing metadata field

- **WHEN** `license`, `repository`, or `engines.dsh` is removed
- **THEN** `pnpm verify` fails naming the missing field

### Requirement: The pack manifest is publishable and its engine range is a bounded tested range

The pack manifest SHALL declare no `private`, an `author`, `keywords`, a
description, and `CHANGELOG.md`, and SHALL NOT declare `bin` (the data CLI is a
pack script, not a launch entry). `engines.dsh` SHALL be a bounded tested range
(`>=0.2.1-rc.5 <0.3.0`): the pinned host as the floor, an upper bound below the
next untested host minor. The pack gate SHALL fail a range missing either end,
and the same string SHALL appear here, in the manifest, and in
`67-dsh-pack-conformance.md`.

#### Scenario: The publish sees no corrections

- **WHEN** `npm publish --dry-run` runs in `packages/bizsim-pack`
- **THEN** npm reports no auto-corrected field and no `private` refusal

#### Scenario: A bounded range admits the tested host

- **WHEN** the manifest is read by the pack gate and by the plugin market
- **THEN** `engines.dsh` includes the pinned host and names an upper bound, so an
  untested host minor is refused instead of silently loaded

#### Scenario: A range without an upper bound is refused

- **WHEN** `engines.dsh` omits the upper bound
- **THEN** `pnpm verify` fails naming the range, because an unbounded floor
  admits a host the pack never ran

#### Scenario: The spec and the manifest cannot disagree

- **WHEN** this requirement names a literal range that differs from
  `packages/bizsim-pack/package.json#engines.dsh`
- **THEN** a test fails, so the authority and the shipped artifact cannot drift
  apart again

#### Scenario: A package bin is declared

- **WHEN** the manifest declares `bin`
- **THEN** the pack gate fails, because the supported launch is the named profile
  and the host does not put a package bin on `PATH`

#### Scenario: The changelog travels with the artifact

- **WHEN** `pnpm pack --dry-run` lists the tarball
- **THEN** `CHANGELOG.md` is in it and the upgrade notes are readable without the
  repository

## REMOVED Requirements

### Requirement: The pack manifest is publishable and its engine range is a floor

**Reason**: the requirement orders the opposite of the shipped contract. It says
`engines.dsh` SHALL NOT declare an upper bound and that the pack gate SHALL fail a
range that carries one; the manifest, `checks/gates/pack.mjs`, two tests and
decision D98 all require a bounded tested range. `docs/00-index.md` makes the
spec the authority, so the wrong text wins over the working code.

**Migration**: replaced by "The pack manifest is publishable and its engine range
is a bounded tested range" in this change. No runtime or data migration; no run
state, gate output or install path changes.

## ADDED Requirements

### Requirement: The pack manifest is publishable and its engine range is a bounded tested range

The pack manifest SHALL declare no `private`, an `author`, `keywords`, a
description, and `CHANGELOG.md`, and SHALL NOT declare `bin` (the data CLI is a
pack script, not a launch entry). `engines.dsh` SHALL be a bounded tested range
(`>=0.2.1-rc.2 <0.3.0`): the pinned host as the floor, an upper bound below the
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

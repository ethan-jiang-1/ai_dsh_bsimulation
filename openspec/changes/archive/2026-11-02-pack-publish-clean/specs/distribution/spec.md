## ADDED Requirements

### Requirement: The pack manifest is publishable and its engine range is a floor

The pack manifest SHALL declare no `private` field, an `author`, `keywords`, a
user-facing `description`, and an npm-style `bin` path, and it SHALL ship
`CHANGELOG.md`. `engines.dsh` SHALL be a floor that includes the pinned host and
SHALL NOT declare an upper bound.

#### Scenario: The publish sees no corrections

- **WHEN** `npm publish --dry-run` runs in `packages/bizsim-pack`
- **THEN** npm reports no auto-corrected field and no `private` refusal

#### Scenario: A floor admits the next host minor

- **WHEN** the manifest is read by the pack gate and by the plugin market
- **THEN** `engines.dsh` includes the pinned host and names no upper bound, so a
  newer host minor is not refused for being newer

#### Scenario: The changelog travels with the artifact

- **WHEN** `pnpm pack --dry-run` lists the tarball
- **THEN** `CHANGELOG.md` is in it and the upgrade notes are readable without the
  repository

### Requirement: The generated manual names the artifact digest from one fact source

`pnpm export-dist` SHALL render the package name, version, tarball, `engines.dsh`,
host baseline, SHA-256, profile name, and port from
`checks/release/manual-facts.mjs`, and the tracked manual SHALL repeat them. When
`_dist/<tarball>` exists, its SHA-256 SHALL equal the manual's digest row, and the
template SHALL hardcode none of the profile name or the port.

#### Scenario: The manual repeats every fact

- **WHEN** the manual is generated and read back
- **THEN** it states each rendered fact verbatim and its version row equals the
  manifest version

#### Scenario: A stale digest fails the gate

- **WHEN** the tarball beside the manual hashes to a different value than the
  manual's SHA-256 row
- **THEN** `pnpm verify` fails naming both values

#### Scenario: One fact, one place

- **WHEN** the profile name or the port changes in its source
- **THEN** the manual follows without editing the template, and a template that
  hardcodes either value fails the parity test

### Requirement: A published version yields a valid market index

`node checks/release/market-index.mjs --published-at <seconds>` SHALL build a
format-1 index from the manifest and locale metadata, copy `engines.dsh`
unchanged, and name `name@version` as the install target. It SHALL refuse a
non-integer publish time or a manifest without `engines.dsh`.

#### Scenario: The index validates with the pinned host

- **WHEN** the generated document is passed to the host's `parseMarketIndex`
- **THEN** it parses, and `marketInstallTarget` resolves to `name@version`

#### Scenario: A version without a range is refused

- **WHEN** the manifest declares no `engines.dsh`
- **THEN** generation exits non-zero and names the missing declaration

#### Scenario: The card text comes from the locale metadata

- **WHEN** the pack's `locale/en.json` and `locale/zh.json` carry `meta.title` and
  `meta.description`
- **THEN** the index carries both languages for the plugin and both parse

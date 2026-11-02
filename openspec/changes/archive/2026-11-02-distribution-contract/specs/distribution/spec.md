# Spec Delta

## ADDED Requirements

### Requirement: The repository states the distribution contract

The repository SHALL keep one page that names the six decisions of a Harness
distribution — runtime, profile, patch layer, app surface, Harness home and data,
lifecycle — and for each axis its owner, the DSH mechanism, the read-back, and
the symptom of a missing axis. The page SHALL name the distributor and the
release artifact as distinct from the distribution, and SHALL state that a
profile is a composition, not a release artifact.

#### Scenario: A reader asks who owns an axis

- **WHEN** a reader opens the distribution contract page
- **THEN** six rows name the axis, the owner, the mechanism, the read-back, and
  the missing-axis symptom

#### Scenario: An axis loses its owner

- **WHEN** a row is removed or its owner cell is empty
- **THEN** the contract-shape test fails naming the axis

## MODIFIED Requirements

### Requirement: The pack manifest is publishable and its engine range is a floor

The pack manifest SHALL declare no `private` field, an `author`, `keywords`, a
user-facing `description`, and it SHALL ship `CHANGELOG.md`. It SHALL NOT declare
a `bin` field: the data CLI is a script inside the pack, invoked by path or by the
generated run-local resolver, and is not an install or launch entry.
`engines.dsh` SHALL be a floor that includes the pinned host and SHALL NOT declare
an upper bound; the pack gate SHALL fail a range that carries one.

#### Scenario: The publish sees no corrections

- **WHEN** `npm publish --dry-run` runs in `packages/bizsim-pack`
- **THEN** npm reports no auto-corrected field and no `private` refusal

#### Scenario: A floor admits the next host minor

- **WHEN** the manifest is read by the pack gate and by the plugin market
- **THEN** `engines.dsh` includes the pinned host and names no upper bound, so a
  newer host minor is not refused for being newer

#### Scenario: An upper bound is refused

- **WHEN** `engines.dsh` declares an upper bound
- **THEN** `pnpm verify` fails naming the range, because the host evaluates the
  floor alone and a ceiling is a second truth

#### Scenario: A package bin is declared

- **WHEN** the manifest declares `bin`
- **THEN** the pack gate fails, because the supported launch is the named profile
  and the host does not put a package bin on `PATH`

#### Scenario: The changelog travels with the artifact

- **WHEN** `pnpm pack --dry-run` lists the tarball
- **THEN** `CHANGELOG.md` is in it and the upgrade notes are readable without the
  repository

### Requirement: The install surface is the host's own

The pack README and the generated manual SHALL open with three host commands —
profile from the shipped `web` template, `dsh plugin --profile <p> add <spec>`,
`dsh --profile <p>` — and SHALL present `bsim setup` as optional: it records an
already installed deployment and does not create, install into, or edit a
profile. They SHALL invoke the data CLI by its path inside the installed pack
(`node <pack>/scripts/bsim/cli.mjs`) and SHALL NOT teach
`profiles/<p>/node_modules/.bin/bsim` as the user entry. They SHALL document the
market's index-source flow, and SHALL name it as available only after the
repository publishes an index.

#### Scenario: Three commands, no product CLI

- **WHEN** a reader opens the README's install section
- **THEN** the first code block is the profile, install, and start triplet, and
  no `bsim` command appears before them

#### Scenario: Setup is optional

- **WHEN** the README or manual describes `bsim setup`
- **THEN** it states that starting the product does not require it, and that it
  refuses before writing when the pack is not a profile layer

#### Scenario: The data CLI is not a bin

- **WHEN** a document shows a `bsim` invocation
- **THEN** it names the pack-script path or the run-local resolver, not
  `node_modules/.bin/bsim`

#### Scenario: Discovery is spelled out

- **WHEN** a reader wants the graphical install
- **THEN** both documents either name the steps (enable the custom-market
  bundle, add this repository's `market-index.json` as an index source, then
  install) or say the index appears with the first published release

## ADDED Requirements

### Requirement: The install surface is the host's own

The pack README and the generated manual SHALL open with three host commands —
profile from the shipped `web` template, `dsh plugin --profile <p> add <spec>`,
`dsh --profile <p>` — and SHALL present `bsim setup` as optional. They SHALL
document the market's index-source flow.

#### Scenario: Three commands, no product CLI

- **WHEN** a reader opens the README's install section
- **THEN** the first code block is the profile, install, and start triplet, and
  no `bsim` command appears before them

#### Scenario: Setup is optional

- **WHEN** the README or manual describes `bsim setup`
- **THEN** it states that starting the product does not require it

#### Scenario: Discovery is spelled out

- **WHEN** a reader wants the graphical install
- **THEN** both documents name the steps: enable the custom-market bundle, add
  this repository's `market-index.json` as an index source, then install

### Requirement: A repository market index matches the manifest or is absent

When `market-index.json` exists, `pnpm verify` SHALL require `format: 1`, an
entry for the pack, and the manifest's current version with the same
`engines.dsh`. Absent, it SHALL be accepted: an index appears with the release
that publishes the version it lists.

#### Scenario: A published release lists itself

- **WHEN** the generator writes the index for the published version
- **THEN** the gate accepts it and the pinned host parser resolves
  `name@version`

#### Scenario: A stale index is refused

- **WHEN** the committed index lists a different version or engine range than
  the manifest
- **THEN** `pnpm verify` fails naming both values

#### Scenario: Before the first publish

- **WHEN** no index file exists
- **THEN** the gate passes, and the release guide's step generates it

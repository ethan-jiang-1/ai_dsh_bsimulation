## ADDED Requirements

### Requirement: The shipped surface has one owner

The pack's shipped file list SHALL be computed by one helper (`shippedFiles` in
`packages/bizsim-pack/src/lib/pack-id.mjs`) shared by `packIdentity` and the repository
`terms` gate. It SHALL match `pnpm pack --dry-run --json` for bare directory entries,
`./` prefixes, dot-named files, and ordered `!` exclusions/re-inclusions, and no second
copy of the glob/walk logic SHALL exist.

#### Scenario: One walk, two consumers

- **WHEN** `packIdentity` and the `terms` gate each need the shipped `.md` surface
- **THEN** both read the same `shippedFiles` helper and neither re-implements the
  glob or walk

#### Scenario: The shipped set matches the packager

- **WHEN** the current manifest is hashed with `shippedFiles`
- **THEN** its file list equals `pnpm pack --dry-run --json` for the same tree

#### Scenario: Bare directories, dotfiles, and exclusions

- **WHEN** a manifest names a bare directory, a `./`-prefixed entry, and a `!`
  exclusion followed by a re-inclusion over a dot-named file
- **THEN** the helper ships the directory recursively, normalises the prefix, and
  honours the exclusion order identically to the packager

### Requirement: Shipped carriers name the phase and gate contract

Every non-terminal phase transition in the machine `TRANSITIONS` table SHALL be reachable
through an `advance --to <phase>` instruction in the shipped Lead skills, and every gate
template's headings SHALL match the gate's required-section constants (`FINAL`, candidate
plan, frame, panel) so a scaffolded document does not start already failing its gate.

#### Scenario: Every phase is reachable from a shipped skill

- **WHEN** the shipped Lead skills are scanned for `advance --to <phase>`
- **THEN** every phase named as a transition target appears at least once, including
  `basis`

#### Scenario: A scaffolded document satisfies its gate's headings

- **WHEN** the shipped `FINAL.template.md` and the candidate/frame/panel templates are
  compared against the gate section constants they scaffold
- **THEN** each required heading matches the gate's exact section name (e.g.
  `## Key judgments`, `## Expert panel`, `## Red team`), not a parenthetical or
  commentary variant

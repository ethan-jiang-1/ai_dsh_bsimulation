# Spec Delta

## MODIFIED Requirements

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

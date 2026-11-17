# Spec Delta — distribution

## ADDED Requirements

### Requirement: Hand-edited release carriers state the current version

The README install path, the CHANGELOG section heading, and the release guide's
current-state prose SHALL name the canonical pack version
(`packages/bizsim-pack/package.json`). These carriers are hand-edited, so the
release gate (`checks/gates/release.mjs`) SHALL fail with a file-named error
when any of them lags a version bump. The generated manual keeps its own
detector and is not re-checked by this row.

#### Scenario: A README install path left on the previous version

- **WHEN** the pack version is bumped and README.md still names
  `dsh-bizsim-pack-<previous>.tgz`
- **THEN** `pnpm verify` fails with an error naming README.md, the stale
  version, and the publish-unit version

#### Scenario: A cut without its CHANGELOG section or release-guide mention

- **WHEN** CHANGELOG.md has no `## <version>` section heading, or
  docs/guides/65-release.md does not mention the current version
- **THEN** `pnpm verify` fails with an error naming the file that lags

#### Scenario: Carriers that match the pack version

- **WHEN** the pack version is X and README, CHANGELOG, and the release guide
  all name X
- **THEN** the release-fact row passes without errors or warnings

### Requirement: Install troubleshooting rows name only entrances the CLI accepts

A README troubleshooting row for a CLI symptom SHALL name only commands, flags,
or environment that the CLI actually accepts. When the failing command is
run-local and takes no flags (for example `bsim status`), the row SHALL say so.
The doc-contract suite SHALL fail when the row regresses to a bare flag
suggestion that the named command refuses.

#### Scenario: The no-workspace row

- **WHEN** README.md documents the `no workspace resolved` symptom
- **THEN** the row names `bsim start --workspace`, `BSIM_WORKSPACE`, or
  `bsim setup --workspace`, and states that `bsim status` is run-local with no
  flags

#### Scenario: A regression to a bare flag

- **WHEN** the row again suggests passing `--workspace` bare
- **THEN** the doc-contract assertion fails and names the row

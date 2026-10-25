# Spec Delta

## ADDED Requirements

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

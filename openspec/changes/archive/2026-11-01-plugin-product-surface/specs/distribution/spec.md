# Spec Delta — distribution

## MODIFIED Requirements

### Requirement: The repository exposes one generated handoff directory

`_dist/` SHALL hold the generated tarball (ignored) and the generated
`安装手册.md` (tracked, the only tracked file). The manual SHALL be produced by
`pnpm export-dist` from the packaged manifest and SHALL describe the plugin
product (pack, launch profile, workspace, run bundle), the actual install
surfaces (Plugins page when published; CLI web-only; self-hosted `bsim setup`;
the current tarball exception), profile roster read-back, workspace resolution,
first run, the data card, and upgrade/uninstall. Its version, package name, and
host baseline rows SHALL match the manifest and the pinned vendor. The README,
pack README, and manual SHALL state one model.

#### Scenario: A fresh export

- **WHEN** `pnpm export-dist` runs
- **THEN** `_dist/` holds one tarball and one manual whose first rows match the
  manifest and the pinned host

#### Scenario: A drifted manual

- **WHEN** the manual's version, package name, or baseline disagrees with the
  manifest or the vendor pin
- **THEN** `pnpm verify` fails and names the row to regenerate

#### Scenario: An extra tracked file

- **WHEN** any file other than `安装手册.md` is tracked under `_dist/`
- **THEN** the release gate fails

#### Scenario: Missing manual

- **WHEN** `_dist/安装手册.md` is absent
- **THEN** the release gate fails and asks for `pnpm export-dist`

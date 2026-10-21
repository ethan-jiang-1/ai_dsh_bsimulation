# host-boundary Specification

## Purpose

Keep the plugin on the pinned DSH public surface and make the host copy
reproducible.

## Requirements

### Requirement: DSH source is vendored and pinned

The repository SHALL keep a regular tracked copy of DSH at the tag and commit
recorded in `vendor/MANIFEST.json`. It SHALL NOT use a git submodule, and
`vendor/dsh` SHALL contain no `.git` metadata.

#### Scenario: Fresh clone resolves the host

- **WHEN** a developer clones the repository without network access
- **THEN** `vendor/dsh` is present as ordinary files and `vendor/MANIFEST.json` names the tag and commit

#### Scenario: A submodule is introduced

- **WHEN** `.gitmodules` exists or `vendor/dsh/.git` is present
- **THEN** the L0 verify gate fails

### Requirement: The pack imports only public DSH packages

The pack SHALL import only packages listed in its `peerDependencies` and SHALL
NOT import paths under `vendor/dsh`.

#### Scenario: Internal host path is imported

- **WHEN** a pack source file imports a path containing `vendor/dsh`
- **THEN** the host-boundary gate fails

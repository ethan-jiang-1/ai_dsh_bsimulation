# host-boundary Specification

## Purpose

Keep the plugin on the pinned DSH public surface and make the host copy
reproducible.

## Requirements

### Requirement: The pack imports only public DSH packages

The pack SHALL import only packages listed in its `peerDependencies` and SHALL
NOT import paths under `vendor/dsh`.

#### Scenario: Internal host path is imported

- **WHEN** a pack source file imports a path containing `vendor/dsh`
- **THEN** the host-boundary gate fails

### Requirement: DSH source is a pinned submodule

The repository SHALL track `vendor/dsh` as a git submodule whose gitlink commit
equals `vendor/MANIFEST.json#commit`, and SHALL record the tag, URL, and init
command in that manifest. `vendor/dsh` SHALL stay read-only: no tracked source
files under it, and no edits to the submodule.

#### Scenario: Fresh clone resolves the host after init

- **WHEN** a developer clones the repository and runs
  `git submodule update --init --recursive`
- **THEN** `vendor/dsh` resolves to the manifest commit and `pnpm verify` passes

#### Scenario: Missing init

- **WHEN** `vendor/dsh` is empty
- **THEN** the vendor gate fails with the init command

#### Scenario: Pin drift

- **WHEN** the submodule HEAD differs from `vendor/MANIFEST.json#commit`
- **THEN** the vendor gate fails

#### Scenario: Tracked copy replaces the gitlink

- **WHEN** `vendor/dsh` is tracked as ordinary files instead of mode `160000`
- **THEN** the vendor gate fails

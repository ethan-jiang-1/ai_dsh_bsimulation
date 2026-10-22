## REMOVED Requirements

### Requirement: DSH source is vendored and pinned

**Reason**: the requirement describes the rejected tracked-copy vendor mode
(“SHALL NOT use a git submodule”, “no `.git` metadata”). D1, `.gitmodules`,
`vendor/MANIFEST.json`, and the L0 vendor gate all implement a pinned submodule,
so the current text is the opposite of the repository.

**Migration**: replaced by “DSH source is a pinned submodule” in this change. No
runtime or data migration; the gate already enforces the submodule.

## ADDED Requirements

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

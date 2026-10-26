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

### Requirement: The BizSim bundle defaults the GUI to Chinese

The BizSim bundle SHALL NOT set a global locale or default preset. A dedicated
`bsim setup` SHALL add `locale.preference: zh` and `agent-preset-registry.default:
lead` through the public entries when the profile has not set them; a shared
setup SHALL leave the profile's existing locale and default preset unchanged.
The pack SHALL NOT call `setLocale` from plugin code, and English SHALL remain
selectable.

#### Scenario: A fresh profile

- **WHEN** a dedicated setup composes a profile without a locale entry
- **THEN** the GUI opens with `lang=zh-CN` and Chinese shell/cockpit copy

#### Scenario: A user prefers English

- **WHEN** the profile patch sets `locale.preference: en`
- **THEN** the GUI opens in English and setup does not override it

#### Scenario: No forced locale

- **WHEN** the client bundle applies
- **THEN** it does not call `setLocale`; the locale service owns the preference

#### Scenario: A shared profile

- **WHEN** the pack is installed into a profile with another bundle or user patch
- **THEN** the effective locale and default preset remain whatever the profile
  already had

### Requirement: The host half reads the effective session directory from the public service

The host half SHALL resolve the run directory from
`ctx.workingDirectory.get(session)` when the working-directory service is
available, and SHALL fall back to `session.header.cwd` only when it is not. It
SHALL NOT use `process.cwd()` for this lookup.

#### Scenario: The service is available

- **WHEN** the working-directory service returns a directory different from the
  session header
- **THEN** the HITL answerer and web-egress guard use the service directory

#### Scenario: The service is absent

- **WHEN** the working-directory service is not mounted
- **THEN** both listeners fall back to the session header without throwing

#### Scenario: The service throws

- **WHEN** the service lookup throws
- **THEN** the listeners fall back to the session header and do not fail the
  request

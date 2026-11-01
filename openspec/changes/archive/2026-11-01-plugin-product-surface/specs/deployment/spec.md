# Spec Delta — deployment

## ADDED Requirements

### Requirement: The product profile is the launch composition

`bsim setup` SHALL create or repair a web profile with base, web-app and the
pack in `dsh.profile.bundles`, add the pack's defaults only for a dedicated
profile, record the workspace, and read the roster back after install. It SHALL
NOT reset an existing profile, write `--profile desktop`, or install a pack that
did not become a profile layer. `bsim start` SHALL remain a thin bootstrap that
execs the named profile.

#### Scenario: A fresh profile

- **WHEN** `bsim setup --workspace W --from-tarball <tgz>` runs against a missing
  profile
- **THEN** the profile is created, the pack is in `dsh.profile.bundles`, and the
  workspace is recorded

#### Scenario: An existing profile

- **WHEN** the target profile already has another bundle or user patch
- **THEN** setup keeps its existing roster/patch and adds the pack without
  resetting it

#### Scenario: The pack is not a layer

- **WHEN** the install command exits 0 but the pack is not in
  `dsh.profile.bundles`
- **THEN** setup fails and asks for a real profile-layer install

#### Scenario: Desktop

- **WHEN** the requested profile is `desktop`
- **THEN** setup refuses and names the reserved profile

## MODIFIED Requirements

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL verify the recorded home, profile, package dependency,
`dsh.profile.bundles` roster, installed pack identity, workspace or run-set type
and boundary, workspace confinement, and port against the live deployment, and
report the DSH binary/mode. It SHALL exit 0 only when no error remains; it SHALL
NOT write or install anything.

#### Scenario: A clean setup

- **WHEN** setup completed and its recorded paths and identity match the live state
- **THEN** `bsim doctor` exits 0 and names the mode, profile, pack version,
  workspace or run set, and port

#### Scenario: Missing pack

- **WHEN** the profile manifest does not select the pack
- **THEN** doctor exits non-zero and names the missing bundle

#### Scenario: One-of-two conflict

- **WHEN** the profile also selects the vendor Agent Teams profile
- **THEN** doctor exits non-zero and names the duplicate layer

#### Scenario: Unwritable data root

- **WHEN** the resolved workspace or run set cannot be written
- **THEN** doctor exits non-zero and names the path and the permission failure

#### Scenario: Copied home

- **WHEN** `setup.json.home` does not resolve to the selected home
- **THEN** doctor exits non-zero and names the stale home and the rerun remedy

#### Scenario: Tampered same-version pack

- **WHEN** the installed pack identity digest differs from `setup.json#pack`
- **THEN** doctor exits non-zero and names the digest mismatch

#### Scenario: File or missing root

- **WHEN** the recorded workspace or `workspaceDocuments` is a file, or a
  setup-owned run set is missing
- **THEN** doctor exits non-zero and names the path and the expected directory

#### Scenario: Invalid CLI port

- **WHEN** `--port` is not an integer from 1 through 65535
- **THEN** doctor exits non-zero with a `FAIL port` line, not a raw Node error

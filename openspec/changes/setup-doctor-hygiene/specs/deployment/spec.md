## MODIFIED Requirements

### Requirement: Setup records an installed deployment

`bsim setup` SHALL resolve the home and profile, ensure the profile exists through the
native `dsh` commands, and verify the pack is in `dsh.profile.bundles` and on disk. Only
then SHALL it write the record (workspace, port, pack identity, CLI path, start command).
It SHALL NOT install a package, write a profile row/patch, or add a product default. It MAY
create the bare web profile when missing. A valueless flag is a usage error, and a failed
host preflight leaves no created workspace.

#### Scenario: A copied pack

- **WHEN** `bsim setup --home /tmp/home --profile bizsim --workspace /tmp/project`
  runs from a copied pack whose bundle is already installed in that profile
- **THEN** it writes `setup.json`, prints a start command, and changes neither
  the pack directory nor the profile patch

#### Scenario: Global home

- **WHEN** the resolved home is the user's `~/.dsh` and `--allow-global` is
  absent
- **THEN** setup exits non-zero before writing and names the condition

#### Scenario: Data root inside the pack

- **WHEN** `--workspace` resolves inside the pack root
- **THEN** setup exits non-zero and names the code/data separation rule

#### Scenario: Existing profile

- **WHEN** the profile exists with other bundles and the pack is already a layer
- **THEN** setup records the deployment without changing the roster or the patch

#### Scenario: A clean profile without the pack

- **WHEN** `bsim setup --home H --profile bizsim` runs and the pack is not in
  `dsh.profile.bundles`
- **THEN** it exits non-zero without writing the deployment record, leaves the
  bare profile without product rows, and names the Plugins page and
  `dsh plugin --profile bizsim add <spec>`

#### Scenario: An installed profile is recorded

- **WHEN** the pack is in the roster and its directory exists
- **THEN** setup writes only `$DSH_HOME/bizsim/setup.json` and the profile patch
  is byte-identical before and after

#### Scenario: A removed install flag

- **WHEN** `--install`, `--from-tarball`, `--link`, `--profile-mode` or
  `--confine-workspace` is passed
- **THEN** setup exits non-zero with the host command or the user-owned setting,
  and writes nothing

#### Scenario: A flag without its value

- **WHEN** `--port` (or another flag that needs a value) is passed with nothing after it
- **THEN** setup exits non-zero with a usage error and writes no record

#### Scenario: A failed host preflight

- **WHEN** the host is missing and `--workspace <new> --create` was passed
- **THEN** setup exits non-zero and the new workspace was not created

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL verify the recorded home, profile, package dependency,
`dsh.profile.bundles` roster, installed pack identity, workspace or run-set type and
boundary, workspace confinement, and port against the live deployment, and report the DSH
binary/mode. It SHALL exit 0 only when no error remains; it SHALL NOT write or install
anything. A version-changing pack upgrade SHALL be a warning, not a failure; the recorded
`dsh` SHALL be the probed host; and a symlinked spelling of the recorded home SHALL be the
same home.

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

#### Scenario: A version-changing upgrade

- **WHEN** the installed pack version differs from `setup.json#pack` and the digest changed
  with it
- **THEN** doctor reports a warning and exits 0

#### Scenario: A custom host

- **WHEN** setup recorded a `dsh` path outside `PATH` and doctor runs without `--dsh`
- **THEN** doctor probes the recorded host and passes

#### Scenario: A symlinked home

- **WHEN** `--home` names a symlink to the recorded home
- **THEN** the home check passes

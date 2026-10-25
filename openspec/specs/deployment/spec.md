# deployment Specification

## Purpose
Define a standalone deployment of the pack: an isolated DSH home and web
profile created from the pack directory, a verified case root outside the pack,
and a read-only environment doctor.

## Requirements

### Requirement: Setup creates an isolated home and web profile

`bsim setup` SHALL require an explicit home, refuse a home resolving to the
user's `~/.dsh` unless `--allow-global` is passed, create a `web` profile if it
does not exist, install the pack into that profile, choose a case root outside
the pack root, write `setup.json` under the home, and print the start command.
It SHALL NOT start a server, bind a port, write the pack tree, or copy provider
credentials.

#### Scenario: A copied pack

- **WHEN** `bsim setup --home /tmp/home --profile bizsim --data /tmp/cases`
  runs from a copied pack with `dsh` available
- **THEN** it creates the profile, installs the pack, writes `setup.json`, and
  prints a start command; the pack directory is unchanged

#### Scenario: Global home

- **WHEN** the resolved home is the user's `~/.dsh` and `--allow-global` is
  absent
- **THEN** setup exits non-zero before writing and names the condition

#### Scenario: Data root inside the pack

- **WHEN** `--data` resolves inside the pack root
- **THEN** setup exits non-zero and names the code/data separation rule

#### Scenario: Existing profile

- **WHEN** the profile exists with other bundles
- **THEN** setup adds the pack without resetting the profile and reports the
  existing bundle list

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL read `setup.json`, the profile manifest, the installed pack
manifest, `BSIM_CASES`, and a port probe. It SHALL report the DSH binary, home,
profile, pack identity, the one-of-two Agent Teams composition, data-root
writability, and port availability. It SHALL exit 0 only when no error-level
finding remains and SHALL NOT write or install anything.

#### Scenario: A clean setup

- **WHEN** setup completed and the data root is writable
- **THEN** `bsim doctor` exits 0 and names the profile, pack version, and case
  root

#### Scenario: Missing pack

- **WHEN** the profile manifest does not select the pack
- **THEN** doctor exits non-zero and names the missing bundle

#### Scenario: One-of-two conflict

- **WHEN** the profile also selects the vendor Agent Teams profile
- **THEN** doctor exits non-zero and names the duplicate layer

#### Scenario: Unwritable data root

- **WHEN** the configured case root cannot be written
- **THEN** doctor exits non-zero and names the path and the permission failure

### Requirement: Case data stays outside the pack

The standalone layout SHALL place the case root outside the pack root. `bsim
list` and `bsim index` SHALL resolve an explicit root, then `BSIM_CASES`, then
`./runs`. Setup SHALL record the chosen root in `setup.json` and SHALL refuse a
root inside the pack. Reinstalling or removing the pack SHALL NOT delete a case.

#### Scenario: Setup default

- **WHEN** setup runs without `--data`
- **THEN** the case root is `<home>/cases`, outside the pack

#### Scenario: Environment override

- **WHEN** `BSIM_CASES` names a directory and no positional root is given
- **THEN** `bsim list` reports cases under that directory

#### Scenario: Pack reinstall

- **WHEN** the pack is removed and reinstalled in the profile
- **THEN** the configured case root and its cases still exist

### Requirement: Setup confines the first-use workspace to the standalone home

`bsim setup` SHALL ensure the profile's `workspace-controller` row sets
`documentsDirectory` to `<home>/workspace-documents` when the profile patch does
not already name that row, create the directory, and record
`workspaceDocuments` in `setup.json`. `bsim doctor` SHALL check the recorded
directory is writable. The row SHALL quote the path and SHALL NOT override a
user-authored `workspace-controller` row.

#### Scenario: A fresh setup

- **WHEN** `bsim setup --home <home>` creates a web profile
- **THEN** the profile patch has a `workspace-controller` row with
  `documentsDirectory` under `<home>`, the directory exists, and
  `setup.json#workspaceDocuments` names it

#### Scenario: An existing user row

- **WHEN** the profile patch already has a `workspace-controller` row
- **THEN** setup leaves it unchanged and reports that it did not add another

#### Scenario: Doctor checks the documents root

- **WHEN** the recorded workspace-documents directory is missing or not
  writable
- **THEN** `bsim doctor` exits non-zero and names the path

#### Scenario: The first-use path

- **WHEN** DSH initializes its first-use workspace for this profile
- **THEN** it resolves under the home's workspace-documents directory, not the
  OS Documents directory

### Requirement: Setup can install a release tarball

`bsim setup --from-tarball <tgz>` SHALL validate that the file exists, install
`file:<absolute tgz>`, compute and record the installed pack identity in
`setup.json`, and remain verifiable with `bsim doctor`. It SHALL refuse
`--from-tarball` together with `--link`, and SHALL refuse a missing or non-file
tarball before writing.

#### Scenario: A clean tarball setup

- **WHEN** `bsim setup --from-tarball ./dsh-bizsim-pack-0.1.0.tgz` runs in a
  temporary home
- **THEN** the profile contains the installed pack, `setup.json#pack` names the
  installed version/digest, and `bsim doctor` passes

#### Scenario: Missing tarball

- **WHEN** the named tarball does not exist
- **THEN** setup exits non-zero before creating the profile

#### Scenario: Link conflict

- **WHEN** `--from-tarball` and `--link` are both passed
- **THEN** setup exits non-zero and names the conflict

#### Scenario: Existing source-directory setup

- **WHEN** `bsim setup` runs without `--from-tarball`
- **THEN** the existing `file:<packRoot>` behavior is unchanged

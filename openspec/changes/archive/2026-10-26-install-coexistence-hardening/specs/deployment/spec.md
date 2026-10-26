# Spec Delta

## ADDED Requirements

### Requirement: Setup resolves the host home and validates data roots

`bsim setup` and `bsim doctor` SHALL resolve the home with DSH's precedence and
normalization: explicit home, `BSIM_HOME`, `DSH_HOME`, then `~/.dsh`; blank
environment values are unset; `~` expands; relative values resolve against the
cwd. Setup SHALL refuse a case root inside the pack, profile, or session state
before writing.

#### Scenario: Blank environment

- **WHEN** `DSH_HOME` is empty or whitespace and no `--home`/`BSIM_HOME` is given
- **THEN** the resolved home is `~/.dsh`, and setup refuses it without
  `--allow-global` instead of writing the cwd

#### Scenario: Tilde home

- **WHEN** `DSH_HOME='~/bizsim-home'` is passed
- **THEN** setup and doctor use the expanded OS-home path, not a literal `~`
  directory

#### Scenario: Root inside the profile

- **WHEN** `--data` resolves under `<home>/profiles/<profile>/node_modules`
- **THEN** setup exits non-zero and names the profile/data separation rule; no
  profile, pack install, or setup record is written

#### Scenario: Root inside session state

- **WHEN** `--data` resolves under `<home>/sessions` or `<home>/bizsim`
- **THEN** setup exits non-zero before writing

## MODIFIED Requirements

### Requirement: Setup confines the first-use workspace to the standalone home

`bsim setup` SHALL parse the effective `workspace-controller` row as block YAML
and SHALL NOT append a duplicate row when the id already exists. In dedicated
mode it SHALL require `documentsDirectory` under `<home>/workspace-documents`;
in shared mode it SHALL leave an existing row unchanged and record
`workspaceConfined: false` unless `--confine-workspace` opts in. It SHALL record
the effective `workspaceDocuments` path and `profileMode`. `bsim doctor` SHALL
check that the recorded path is a directory and, when confined, that the profile
row is enabled and names that path.

#### Scenario: A fresh setup

- **WHEN** `bsim setup --home <home>` creates a dedicated web profile
- **THEN** the profile patch has one enabled `workspace-controller` row with
  `documentsDirectory` under `<home>`, the directory exists, and
  `setup.json` records it as confined

#### Scenario: An existing user row

- **WHEN** the profile patch already has a usable `workspace-controller` row
- **THEN** setup leaves it unchanged, records its path, and shared mode marks it
  unconfined when the path is outside `<home>/workspace-documents`

#### Scenario: Doctor checks the documents root

- **WHEN** the recorded workspace-documents directory is missing, is a file, or
  the confined row is disabled/does not match
- **THEN** `bsim doctor` exits non-zero and names the path and condition

#### Scenario: The first-use path

- **WHEN** DSH initializes its first-use workspace for a confined profile
- **THEN** it resolves under the home's workspace-documents directory, not the
  OS Documents directory

#### Scenario: Unusable user row

- **WHEN** the existing row is disabled, lacks `documentsDirectory`, or uses an
  unsupported flow shape
- **THEN** setup exits non-zero with an actionable message and does not append a
  second row

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL read `setup.json`, the profile manifest, the installed pack
manifest, `BSIM_CASES`, and a port probe. It SHALL verify that `setup.home`,
`setup.profile`, `setup.casesRoot`, `setup.workspaceDocuments`, and
`setup.pack` identity agree with the live home, profile, directories, and
installed pack. It SHALL report the DSH binary, mode, pack identity, one-of-two
composition, workspace confinement, data-root existence/type, and port
availability. It SHALL exit 0 only when no error-level finding remains and SHALL
NOT write or install anything.

#### Scenario: A clean setup

- **WHEN** setup completed and its recorded paths and identity match the live state
- **THEN** `bsim doctor` exits 0 and names the mode, profile, pack version, case
  root, and workspace status

#### Scenario: Missing pack

- **WHEN** the profile manifest does not select the pack
- **THEN** doctor exits non-zero and names the missing bundle

#### Scenario: One-of-two conflict

- **WHEN** the profile also selects the vendor Agent Teams profile
- **THEN** doctor exits non-zero and names the duplicate layer

#### Scenario: Unwritable data root

- **WHEN** the configured case root cannot be written
- **THEN** doctor exits non-zero and names the path and the permission failure

#### Scenario: Copied home

- **WHEN** `setup.json.home` does not resolve to the selected home
- **THEN** doctor exits non-zero and names the stale home and the rerun remedy

#### Scenario: Tampered same-version pack

- **WHEN** the installed pack identity digest differs from `setup.json#pack`
- **THEN** doctor exits non-zero and names the digest mismatch

#### Scenario: File or missing root

- **WHEN** `casesRoot` or `workspaceDocuments` is a file, or a setup-owned
  `casesRoot` is missing
- **THEN** doctor exits non-zero and names the path and the expected directory

#### Scenario: Invalid CLI port

- **WHEN** `--port` is not an integer from 1 through 65535
- **THEN** doctor exits non-zero with a `FAIL port` line, not a raw Node error

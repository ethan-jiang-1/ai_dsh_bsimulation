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

`bsim doctor` SHALL verify the recorded home, profile, pack identity, root
directories, workspace confinement, and port against the live deployment, report
the DSH binary/mode/composition, and exit 0 only when no error remains; it SHALL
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

### Requirement: The new-case route writes only under the configured case root

`POST /bizsim/cases/new` SHALL resolve the case root from the setup record or `BSIM_CASES`, require a non-empty question and a supported payload, and reject a missing root, invalid or occupied slug, unreadable/empty/oversized BP, or unsupported run type. It SHALL claim the target exclusively before initialization and clean up only its own reservation or staging on failure. It SHALL return `{ casePath, runId }` only after successful initialization.

#### Scenario: A valid create

- **WHEN** the root exists, the slug is free, the question is non-empty, and the BP is readable and under the bound
- **THEN** exactly one case is created under the configured root with `state.json`, `RUN_RECORD.md`, `RUN.md`, and `input/BP.md`, and the submitted question reaches the protocol initializer

#### Scenario: Concurrent requests use the same slug

- **WHEN** two create requests concurrently reserve the same `case-<slug>` target
- **THEN** exactly one request succeeds and the other fails without deleting or changing the successful case

#### Scenario: Initialization fails after reservation

- **WHEN** `bsim init` fails after this request acquired the target reservation
- **THEN** this request removes only its own reservation/staging data and leaves no partial case directory

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists before the request
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** no setup record or `BSIM_CASES` resolves
- **THEN** the route rejects with an actionable message and writes nothing

#### Scenario: Invalid entry payload

- **WHEN** the question is blank, the BP is unreadable/empty/oversized, or the run type is unsupported
- **THEN** the route returns an actionable error and writes no case data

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

`bsim setup` SHALL parse the effective `workspace-controller` row as block YAML
and never append a duplicate. Dedicated mode SHALL require the directory under
`<home>/workspace-documents`; shared mode SHALL leave an existing row unchanged
and record `workspaceConfined: false` unless `--confine-workspace` opts in. It
SHALL record the effective path and `profileMode`; `bsim doctor` SHALL verify
the path is a directory and, when confined, that the enabled row names it.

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

### Requirement: Setup defaults the case root outside the DSH home

`bsim setup` SHALL resolve the case root in the order explicit `--data`,
`BSIM_CASES`, then `<home>/../BizSim/cases`. The default SHALL be outside
`$DSH_HOME` and outside the pack root. An existing setup record's recorded
`casesRoot` SHALL win on a rerun unless `--data` or `BSIM_CASES` is given.

#### Scenario: A default setup

- **WHEN** `bsim setup --home /tmp/home --profile bizsim` runs without `--data`
  and without `BSIM_CASES`
- **THEN** `setup.json#casesRoot` is `<home>/../BizSim/cases`, not
  `<home>/cases`, and the directory exists

#### Scenario: An environment root

- **WHEN** `BSIM_CASES=/tmp/cases` and no `--data` is given
- **THEN** setup records `/tmp/cases` as the case root

#### Scenario: An existing record

- **WHEN** a setup record already names `<home>/cases` and setup runs again
  without `--data` or `BSIM_CASES`
- **THEN** the recorded root is kept and no case is moved

### Requirement: Doctor exposes the deployment data inventory

`bsim doctor --data` SHALL print one row per deployment fact (home, profile,
setup record, cases root, workspace documents, sessions, installed pack, and
profile patch) with its path, existence, file mode when it exists, owner, and
delete instruction. It SHALL NOT write. `--json` SHALL carry the same rows
under `data`. `doctor` SHALL warn when the case root is inside `$DSH_HOME`.

#### Scenario: A clean deployment

- **WHEN** setup completed and `bsim doctor --data` runs
- **THEN** every row names a path and an owner, and the exit code is zero

#### Scenario: A case root inside the home

- **WHEN** `setup.json#casesRoot` is `<home>/cases`
- **THEN** doctor prints `WARN cases-root-in-home` and names the deletion risk

#### Scenario: A missing record

- **WHEN** the home has no setup record
- **THEN** `doctor --data` reports the record as absent without failing the
  whole deployment check

### Requirement: Clean removes only deployment metadata

`bsim clean --home <dir> [--profile <name>] --yes` SHALL delete the deployment
record under `$DSH_HOME/bizsim` and the empty `bizsim` directory. It SHALL NOT
delete a case, a session, a profile, a workspace document, or the installed
pack. Without `--yes` it SHALL fail before writing. It SHALL refuse the global
home unless `--allow-global` is passed and SHALL refuse a path outside the
resolved home.

#### Scenario: A clean run

- **WHEN** a case and a session exist and `clean --home <home> --yes` runs
- **THEN** the setup record is gone and the case and session are unchanged

#### Scenario: No confirmation

- **WHEN** `clean --home <home>` runs without `--yes`
- **THEN** it exits non-zero and removes nothing

#### Scenario: A path outside the home

- **WHEN** `--home` resolves outside the requested record root
- **THEN** the command refuses and names the resolved home

### Requirement: The setup record is a per-profile registry

`$DSH_HOME/bizsim/setup.json` SHALL store one record per profile under a
`schema: 2` registry (`profiles: {<name>: record}`). `bsim setup` and `bsim
doctor` SHALL read and write only the selected profile's entry. A schema-1
record SHALL remain readable when its `profile` matches; a setup or clean write
SHALL upgrade the file to schema 2 and keep every existing entry. `bsim doctor`
SHALL report a missing entry for the selected profile rather than using another
profile's record.

#### Scenario: Two profiles in one home

- **WHEN** setup runs for `bizsim` and then for `bizsim-dev` in the same home
- **THEN** the registry holds both entries and neither overwrites the other

#### Scenario: A legacy record

- **WHEN** a schema-1 record names `bizsim` and doctor selects `bizsim`
- **THEN** doctor reads it and the next setup writes a schema-2 registry

#### Scenario: Another profile's record

- **WHEN** a schema-1 record names `bizsim` and doctor selects `bizsim-dev`
- **THEN** doctor reports the legacy record as belonging to a different profile

#### Scenario: Clean one profile

- **WHEN** `bsim clean --home <home> --profile bizsim --yes` runs
- **THEN** the `bizsim` entry is removed and `bizsim-dev` remains

### Requirement: Case-root discovery consults the setup record

`bsim list` and `bsim index` SHALL resolve the case root in the order explicit
positional root, `BSIM_CASES`, the selected setup record's `casesRoot`, then
`./runs` with a warning. When more than one profile record exists and no
explicit or environment root is given, the command SHALL fail and name the
profiles. It SHALL NOT scan for cases.

#### Scenario: A setup-only shell

- **WHEN** setup recorded `/tmp/cases` and `bsim list` runs without a positional
  root or `BSIM_CASES`
- **THEN** it lists `/tmp/cases`

#### Scenario: An explicit root

- **WHEN** a positional root and `BSIM_CASES` disagree
- **THEN** the positional root wins

#### Scenario: Two profiles

- **WHEN** the registry holds `bizsim` and `bizsim-dev` and no root is given
- **THEN** the command fails and names both profiles

#### Scenario: No record

- **WHEN** no setup record exists and no root is given
- **THEN** the command uses `./runs` and prints a warning

### Requirement: The case archive lives under the case root

The archive SHALL be `<case-root>/.archive/<basename>__<utc>/` with a sidecar
`<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep ignoring dot
directories, so an archived case is not an active case. The archive SHALL NOT
be a new case root or a second state store.

#### Scenario: List after archive

- **WHEN** a case is archived under the case root
- **THEN** `bsim list` does not show it and the case root has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`

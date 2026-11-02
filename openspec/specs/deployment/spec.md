# deployment Specification

## Purpose
Define a deployment of the pack: an isolated DSH home and web profile, a
user-owned workspace whose `runs/` holds the run set, and a read-only
environment doctor.

## Requirements

### Requirement: Setup creates an isolated home and web profile

`bsim setup` SHALL resolve the home, refuse `~/.dsh` without `--allow-global`, create a
`web` profile if absent, install the pack, record the workspace, write `setup.json`,
and print the start command; `--create` SHALL create a missing workspace. It SHALL
NOT start a server, bind a port, write the pack, or copy credentials.

#### Scenario: A copied pack

- **WHEN** `bsim setup --home /tmp/home --profile bizsim --workspace /tmp/project`
  runs from a copied pack with `dsh` available
- **THEN** it creates the profile, installs the pack, writes `setup.json`, and
  prints a start command; the pack directory is unchanged

#### Scenario: Global home

- **WHEN** the resolved home is the user's `~/.dsh` and `--allow-global` is
  absent
- **THEN** setup exits non-zero before writing and names the condition

#### Scenario: Data root inside the pack

- **WHEN** `--workspace` resolves inside the pack root
- **THEN** setup exits non-zero and names the code/data separation rule

#### Scenario: Existing profile

- **WHEN** the profile exists with other bundles
- **THEN** setup adds the pack without resetting the profile and reports the
  existing bundle list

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

### Requirement: The new-case route writes only under the workspace's run set

`POST /bizsim/cases/new` SHALL require a `workspace` outside the pack, the home,
and every DSH-owned root, and SHALL write only under `<workspace>/runs/`. It
SHALL reject a missing or invalid workspace, an invalid or occupied slug, a bad
BP, or an unsupported run type, claim the target exclusively, and return
`{ casePath, runId }` only after initialization. It SHALL NOT read
`BSIM_CASES`, `--data`, or a recorded `casesRoot`.

#### Scenario: A valid create

- **WHEN** the workspace exists, the slug is free, the question is non-empty, and
  the BP is readable and under the bound
- **THEN** exactly one run is created under `<workspace>/runs/` with
  `state.json`, `RUN_RECORD.md`, `RUN.md`, and `input/BP.md`, and the submitted
  question reaches the protocol initializer

#### Scenario: Concurrent requests use the same slug

- **WHEN** two create requests concurrently reserve the same `case-<slug>` target
- **THEN** exactly one request succeeds and the other fails without deleting or
  changing the successful run

#### Scenario: Initialization fails after reservation

- **WHEN** `bsim init` fails after this request acquired the target reservation
- **THEN** this request removes only its own reservation/staging data and leaves
  no partial run directory

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists before the request
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** the request names no workspace, a workspace that does not exist, or
  the legacy `BSIM_CASES`/`casesRoot` value
- **THEN** the route returns a 400 with an actionable message and writes nothing

#### Scenario: Invalid entry payload

- **WHEN** the question is blank, the BP is unreadable/empty/oversized, or the run
  type is unsupported
- **THEN** the route returns an actionable error and writes no run data

### Requirement: Case data stays outside the pack

A run bundle SHALL live inside a user-owned workspace, outside the pack root and
outside `$DSH_HOME`. Setup SHALL record the workspace rather than a data root,
and `bsim init` SHALL refuse a workspace inside the pack, the home, or a
DSH-owned root. Reinstalling or removing the pack SHALL NOT delete a run.

#### Scenario: Setup default

- **WHEN** setup runs without `--workspace`, `BSIM_WORKSPACE`, or a prior record
- **THEN** it records no workspace and creates no data root

#### Scenario: Environment override removed

- **WHEN** `BSIM_CASES` is set
- **THEN** `bsim list` exits non-zero and explains that the legacy root was
  removed in favor of `--workspace`

#### Scenario: A workspace outside the app home

- **WHEN** a workspace under the OS home but outside `$DSH_HOME` is used
- **THEN** the run bundle is created under `<workspace>/runs/` and survives a
  pack reinstall

#### Scenario: A legacy root is not read

- **WHEN** an old case root is named through `BSIM_CASES` or `casesRoot`
- **THEN** the command fails with a removal message; `bsim adopt` is the only
  explicit import path

#### Scenario: Pack reinstall

- **WHEN** the pack is removed and reinstalled in the profile
- **THEN** the workspace, the run set, and every run still exist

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

- **WHEN** `bsim setup --from-tarball ./dsh-bizsim-pack-<version>.tgz` runs in a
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
cwd. Setup SHALL refuse a workspace inside the pack, the profile tree, the
session state, the deployment metadata, the workspace documents, or the home
itself before writing.

#### Scenario: Blank environment

- **WHEN** `DSH_HOME` is empty or whitespace and no `--home`/`BSIM_HOME` is given
- **THEN** the resolved home is `~/.dsh`, and setup refuses it without
  `--allow-global` instead of writing the cwd

#### Scenario: Tilde home

- **WHEN** `DSH_HOME='~/bizsim-home'` is passed
- **THEN** setup and doctor use the expanded OS-home path, not a literal `~`
  directory

#### Scenario: Root inside the profile

- **WHEN** `--workspace` resolves under `<home>/profiles/<profile>/node_modules`
- **THEN** setup exits non-zero and names the profile/data separation rule; no
  profile, pack install, or setup record is written

#### Scenario: Root inside session state

- **WHEN** `--workspace` resolves under `<home>/sessions` or `<home>/bizsim`
- **THEN** setup exits non-zero before writing

### Requirement: Doctor exposes the deployment data inventory

`bsim doctor --data` SHALL print one row per deployment fact — home, profile,
setup record, workspace, run set, workspace documents, sessions, installed pack,
profile patch — with its path, existence, file mode when it exists, owner, and
delete instruction. It SHALL NOT write. `--json`
SHALL carry the same rows under `data`. It SHALL warn when data lives inside
`$DSH_HOME`.

#### Scenario: A clean deployment

- **WHEN** setup completed with a workspace and `bsim doctor --data` runs
- **THEN** every row names a path and an owner, the workspace and run-set rows
  are present, and the exit code is zero

#### Scenario: A legacy casesRoot record

- **WHEN** a setup record still carries `casesRoot` and no workspace
- **THEN** doctor reports no workspace and does not treat `casesRoot` as a run
  set; the record is not a discovery source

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

### Requirement: The case archive lives under the workspace's run set

The archive SHALL be `<workspace>/runs/.archive/<basename>__<utc>/` with a
sidecar `<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep
ignoring dot directories, so an archived case is not an active case. The archive
SHALL NOT be a new workspace or a second state store.

#### Scenario: List after archive

- **WHEN** a run is archived under the workspace's run set
- **THEN** `bsim list` does not show it and the run set has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`

### Requirement: Setup resolves the default workspace

`bsim setup` SHALL resolve a default workspace from `--workspace`, then
`BSIM_WORKSPACE`, then the selected setup record, and SHALL record it as
`workspace {path}` on that profile's entry. Without any of the three it SHALL
record no workspace and create no data directory. It SHALL refuse a path that is
missing, a file, or inside the pack, the home, or a DSH-owned root.

#### Scenario: An explicit workspace

- **WHEN** `bsim setup --home H --profile bizsim --workspace W` runs and `W` is
  an existing directory outside the protected roots
- **THEN** `setup.json#profiles.bizsim.workspace.path` is `W` and no run set is
  created

#### Scenario: No workspace given

- **WHEN** setup runs with no flag, no `BSIM_WORKSPACE`, and no prior record
- **THEN** it completes without a `workspace` field and creates no directory

#### Scenario: A refused path

- **WHEN** `--workspace` names a file, a missing path, or a directory inside
  `$DSH_HOME`
- **THEN** setup exits non-zero, names the path and the rule, and writes no
  record change

### Requirement: Run-set discovery resolves a workspace

`bsim list`, `bsim index`, `bsim doctor`, and `bsim start` SHALL resolve one
workspace: `--workspace`, `BSIM_WORKSPACE`, the setup record's `workspace.path`,
then the nearest qualifying ancestor. `BSIM_CASES`, `--data`, and `casesRoot`
SHALL fail with a removal message. No match or multiple profiles SHALL fail with
actionable commands.

#### Scenario: An explicit workspace

- **WHEN** `bsim list --workspace W` runs and `W/runs` is a run set
- **THEN** it lists the runs under `W/runs`

#### Scenario: An explicit run set

- **WHEN** `bsim list /tmp/cases` or `BSIM_CASES=/tmp/cases bsim list` runs
- **THEN** it exits non-zero and explains that the legacy root was removed and
  `--workspace` is the replacement

#### Scenario: From inside a run

- **WHEN** `bsim list` runs in `<ws>/runs/case-x/basis` with no flag or env
- **THEN** the resolved workspace is `<ws>` and the lists are its runs

#### Scenario: Nothing resolves

- **WHEN** no explicit path, environment value, record, or qualifying ancestor
  exists
- **THEN** the command exits non-zero and prints `--workspace`,
  `BSIM_WORKSPACE`, and `bsim setup --workspace` as the next steps

### Requirement: bsim start resolves a workspace and launches the profile

`bsim start` SHALL resolve the workspace from `--workspace`, then
`BSIM_WORKSPACE`, then the selected setup record, and SHALL exec the native
`dsh --profile <p> --port <n>` with `BSIM_WORKSPACE` set when a workspace
resolved. Without a workspace it SHALL still launch and leave the choice to the
page. It SHALL forward termination signals, propagate the child's exit status,
and SHALL NOT create a profile, choose a port, or write a run.

#### Scenario: A planned launch

- **WHEN** `bsim start --workspace W --port 3210 --dry-run` runs
- **THEN** it prints the resolved workspace, profile, port, and the exact argv,
  and executes nothing

#### Scenario: No workspace

- **WHEN** no workspace resolves from flag, environment, record, or ancestor
- **THEN** the launch still plans the profile and omits `BSIM_WORKSPACE`

#### Scenario: An invalid port

- **WHEN** `--port` is not a TCP port
- **THEN** the command exits non-zero before spawning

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

### Requirement: Setup claims a profile only when it is the product's own

`bsim setup` SHALL treat a profile as dedicated only when `--profile-mode
dedicated` is passed, when the profile name is the product default (`bizsim`), or
when that profile's setup record already records dedicated mode. Any other
profile SHALL be shared: setup SHALL NOT append or change `agent-preset-registry`,
`locale`, or `workspace-controller` rows there unless `--confine-workspace` is
passed. An empty profile patch SHALL NOT imply ownership.

#### Scenario: A shipped profile is left alone

- **WHEN** `bsim setup` targets the shipped `web` profile the host initialized,
  without `--profile-mode`
- **THEN** the profile patch is byte-identical afterwards, no
  `agent-preset-registry`, `locale`, or `workspace-controller` row is added, and
  `setup.json` records shared mode

#### Scenario: The product profile gets its defaults

- **WHEN** `bsim setup --profile bizsim` runs without `--profile-mode`
- **THEN** the patch gains the dedicated `workspace-controller`,
  `agent-preset-registry`, and `locale` rows and `setup.json` records dedicated

#### Scenario: An explicit mode wins over the name

- **WHEN** `--profile-mode dedicated` is passed with a custom profile name, or
  `--profile-mode shared` is passed with `bizsim`
- **THEN** the requested mode decides, and shared writes no product row

#### Scenario: A recorded mode is stable

- **WHEN** a profile whose setup record already says dedicated is set up again
  without `--profile-mode`
- **THEN** it stays dedicated and setup does not rewrite the existing rows

### Requirement: Uninstall removes the product's profile rows and record

`bsim uninstall --profile <p>` SHALL remove only rows the product writes whose
block text still matches the values setup writes for that home, SHALL leave any
edited or user-owned row in place and name it, SHALL delete that profile's setup
record, and SHALL print the `dsh plugin` removal command. It SHALL NOT delete
workspace, run, or session data and SHALL be idempotent.

#### Scenario: The rows setup wrote are removed

- **WHEN** setup wrote the three dedicated rows and `bsim uninstall --profile
  bizsim` runs
- **THEN** those rows and their setup record are gone, the patch keeps its header
  comments, and the command to remove the package is printed

#### Scenario: An edited row is kept

- **WHEN** the user changed `documentsDirectory` or the default preset after setup
- **THEN** uninstall leaves that row untouched and reports it instead of deleting
  a user-owned value

#### Scenario: Uninstall is idempotent

- **WHEN** `bsim uninstall --profile bizsim` runs twice
- **THEN** the second run exits 0, changes no file, and still prints the removal
  command

#### Scenario: Data survives

- **WHEN** the workspace already holds `runs/case-<slug>/`
- **THEN** uninstall removes no file under the workspace and the run still reads
  after the package is removed

### Requirement: The run-local resolvers agree on one branch

A run carries two resolvers: the POSIX `bin/bsim` shell wrapper and the
cross-platform `bin/bsim.mjs` that `bin/bsim.cmd` calls. Both SHALL try
`BSIM_PACK`, then `PATH`, then the repository fallback, in that order, and SHALL
report the branch they used (`BSIM_PACK`, `PATH`, `REPO_FALLBACK`) when asked
with `--which`.

#### Scenario: Both resolvers pick PATH

- **WHEN** a run sits inside a tree that also holds `packages/bizsim-pack` and a
  `bsim` is on `PATH`
- **THEN** `./bin/bsim --which` and `node bin/bsim.mjs --which` both name `PATH`
  and the same file

#### Scenario: The repository fallback is last

- **WHEN** nothing is on `PATH` and no `BSIM_PACK` is set, and the run is inside
  such a tree
- **THEN** both resolvers name `REPO_FALLBACK`

#### Scenario: BSIM_PACK wins

- **WHEN** `BSIM_PACK` names a pack directory
- **THEN** both resolvers name `BSIM_PACK` regardless of `PATH`

### Requirement: bsim names the branch it resolved

`bsim --which` SHALL print one line `bsim: branch=<name> cli=<absolute path>`
and exit 0 without reading a run. The pack CLI itself SHALL answer the same line
with `branch=DIRECT` when it is invoked without a resolver.

#### Scenario: A branch is visible

- **WHEN** any resolver or the CLI runs with `--which`
- **THEN** it prints exactly one line naming the branch and the absolute CLI path,
  and exits 0

#### Scenario: Which is not a run command

- **WHEN** `--which` is passed
- **THEN** no run is read, created, or required, and no other command runs

### Requirement: A dedicated profile hides the host Trajectory tab

`bsim setup` SHALL, for a dedicated profile only, write `- id: ui-trajectory`
with `disabled: true` into the profile patch, keeping any row the profile already
carries. A shared profile SHALL be left with the host default. `bsim uninstall`
SHALL remove that row while its text is unchanged, like the other product rows.

#### Scenario: Dedicated setup disables the tab

- **WHEN** `bsim setup --profile bizsim` completes
- **THEN** `dsh --profile bizsim --dump-config` shows `id: ui-trajectory` with
  `disabled: true`, and the other product rows are unchanged

#### Scenario: A shared profile keeps the host default

- **WHEN** `bsim setup` targets a shared profile
- **THEN** the profile patch gains no `ui-trajectory` row and the host default
  stands

#### Scenario: Uninstall takes the row back

- **WHEN** `bsim uninstall --profile bizsim` runs after a dedicated setup
- **THEN** the `ui-trajectory` row is removed with the others, and a second run
  changes nothing

#### Scenario: A user-edited row is kept

- **WHEN** the user changed that row after setup
- **THEN** uninstall leaves it in place and names it

# deployment Specification

## Purpose
Define a deployment of the pack: an isolated DSH home and web profile, a
user-owned workspace whose `runs/` holds the run set, and a read-only
environment doctor.

## Requirements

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
boundary, and port against the live deployment, and report the DSH binary/mode. It SHALL
exit 0 only when no error remains; it SHALL NOT write or install anything. A
version-changing upgrade SHALL be a warning; the recorded `dsh` SHALL be probed; and a
symlinked spelling of the recorded home SHALL be the same home.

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

The archive SHALL be `<workspace>/runs/.archive/<basename>__<utc>/` with a sidecar
`<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep ignoring dot directories,
so an archived case is not an active case. The archive SHALL NOT be a new workspace or a
second state store. A default restore SHALL use the sidecar basename and stay directly under
the original runs root. A purge SHALL append its audit row before deleting, so a failed
audit leaves the case and sidecar in place.

#### Scenario: List after archive

- **WHEN** a run is archived under the workspace's run set
- **THEN** `bsim list` does not show it and the run set has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`

#### Scenario: A sidecar basename cannot escape runs

- **WHEN** the sidecar's `original_basename` contains `..` or a path separator
- **THEN** the default restore stays directly under `<workspace>/runs` and never
  writes outside it

#### Scenario: A failed purge audit

- **WHEN** the audit append fails while purging
- **THEN** the purge fails naming the audit and the archived case and sidecar remain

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

### Requirement: Uninstall removes the deployment record only

`bsim uninstall --home <dir> --profile <p>` SHALL delete only that profile's
deployment record and print the `dsh plugin --profile <p> remove
dsh-bizsim-pack` command. It SHALL NOT edit a profile patch by default, and
SHALL NOT delete a workspace, run, session or the installed pack.
`--legacy-rows` SHALL remove the four 0.3.x rows only while their text still
matches.

#### Scenario: The rows setup wrote are removed

- **WHEN** setup wrote the four 0.3.x rows and `bsim uninstall --legacy-rows`
  runs
- **THEN** those rows and the deployment record are gone, the patch keeps its
  header comments, and the command to remove the package is printed

#### Scenario: An edited row is kept

- **WHEN** the user changed `documentsDirectory`, the default preset or the
  locale after 0.3.x setup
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

#### Scenario: A new deployment is uninstalled

- **WHEN** a 0.4.0 deployment is uninstalled and the package removed
- **THEN** the record is gone, the profile patch is byte-identical, and the run
  set is unchanged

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

### Requirement: Doctor reports a profile without a Web surface

`bsim doctor` SHALL verify that the selected profile's `dsh.profile.bundles`
contains `@deepseek-ai/dsh-web-app`, and SHALL report a named `web-surface`
failure when it does not. A profile that carries the pack but no Web bundle
cannot show the product: the host starts headless and the BizSim panel never
mounts. The check SHALL be read-only, like every other doctor check.

#### Scenario: A base-only profile fails

- **WHEN** the profile selects `dsh-bizsim-pack` and `@deepseek-ai/dsh-base` but
  not `@deepseek-ai/dsh-web-app`
- **THEN** doctor exits non-zero and names `web-surface`, saying `bsim start`
  cannot open the Web surface

#### Scenario: A web profile passes

- **WHEN** the profile selects `@deepseek-ai/dsh-web-app`
- **THEN** the `web-surface` check passes and doctor's other checks are unchanged

### Requirement: Setup refuses to replace a directory that is not a profile

`bsim setup` SHALL NOT create a profile over an existing non-empty directory that
has no `package.json`. The host's `--from-default-profile` replaces the target
directory, so creating over a user's directory would delete files the product
does not own. `bsim setup` SHALL refuse before calling the host, naming the
directory and the two remedies (move it, or choose another `--profile`), and
SHALL leave every file in place. An absent or empty directory still creates a
profile.

#### Scenario: A non-profile directory is refused

- **WHEN** `profiles/<name>/` exists with files but no `package.json`
- **THEN** `bsim setup` exits non-zero, names the directory, and the files are
  unchanged

#### Scenario: An empty directory is created into

- **WHEN** `profiles/<name>/` exists and is empty
- **THEN** setup creates the web profile there instead of refusing

### Requirement: Doctor reports a preset skill root with no skill file

`bsim doctor` SHALL verify that each installed pack preset's `skills/` directory
resolves to at least one `<skill>/SKILL.md`, at the same
`node_modules/dsh-bizsim-pack/presets/<role>/skills/` path the preset patch
passes to `skill-filesystem`. A skill root that is empty or missing SHALL be a
named `skill-root` error, because the host only warns: the preset mounts, a
session starts, and the agent has no procedures. The check SHALL be read-only.

#### Scenario: A preset with no skill file fails

- **WHEN** the installed pack's `presets/lead/skills/` is missing or holds no
  `<skill>/SKILL.md`
- **THEN** doctor exits non-zero, names `skill-root`, and names the role

#### Scenario: A complete install passes

- **WHEN** every preset's skills directory holds at least one `<skill>/SKILL.md`
- **THEN** the `skill-root` check passes and the other checks are unchanged

### Requirement: One resolver decides what a workspace input is

`bsim` SHALL resolve an explicit, environment, or recorded workspace path through one
shared function. A run set that is not also a workspace SHALL be refused with the parent
project directory named, and SHALL NOT be read as a project with a nested `runs/`. A run
bundle SHALL be refused the same way, and a valueless `--workspace` SHALL be a usage error,
not a fallback. Every read command, `bsim doctor`, and the host's cases read SHALL use it;
`runs` SHALL be a real directory in the workspace.

#### Scenario: A run set passed as the workspace

- **WHEN** `bsim list --workspace <project>/runs` runs
- **THEN** it exits non-zero and names `<project>` as the directory to pass

#### Scenario: Doctor refuses the same input

- **WHEN** `bsim doctor --workspace <project>/runs` runs
- **THEN** the environment check fails rather than passing a `runs/runs` path
  that does not exist

#### Scenario: A project directory still works

- **WHEN** `--workspace` names a directory whose `runs/` qualifies, or an ancestor
  of one
- **THEN** the run set is `<workspace>/runs` and the command behaves as before

#### Scenario: A run bundle passed as the workspace

- **WHEN** `bsim list --workspace <workspace>/runs/case-x` runs
- **THEN** it exits non-zero, names the run bundle, and writes no `runs/` inside it

#### Scenario: A valueless workspace flag

- **WHEN** `bsim list --workspace` runs with nothing after the flag
- **THEN** it exits non-zero naming the missing value, instead of falling back to an ancestor

#### Scenario: A symlinked run set path

- **WHEN** `<workspace>/runs` is a symbolic link and a read command or `bsim doctor`
  resolves `<workspace>`
- **THEN** it exits non-zero, names the link and its target, and reads or lists no
  run through the link

#### Scenario: The cases route refuses a symlinked run set

- **WHEN** `POST /bizsim/cases` receives a workspace whose `runs/` is a symbolic link
- **THEN** it answers 400 naming the link, and lists no run from outside the workspace

### Requirement: A workspace write refuses a run set

Every command that creates or records a workspace SHALL apply the same run-set
refusal as the read resolver: `bsim init`, `bsim setup`, `bsim adopt`, and the
host's new-case route SHALL NOT read a run set as a project directory. A run set
passed as `--workspace` SHALL fail with the parent directory named and SHALL
write nothing, so product data cannot be scattered into a nested `<runSet>/runs`
that no read command lists. A symlinked or non-directory `runs` SHALL be refused
before any write.

#### Scenario: init refuses a run set and writes nothing

- **WHEN** `bsim init --workspace <project>/runs` runs with a valid BP and type
- **THEN** it exits non-zero, names `<project>`, and `<project>/runs/runs` does
  not exist afterwards

#### Scenario: The host route refuses the same input

- **WHEN** the new-case route receives a workspace that qualifies as a run set
- **THEN** it answers a refusal code instead of creating a case under a nested run
  set

#### Scenario: A project directory still creates a run

- **WHEN** `--workspace` names a project whose `runs/` qualifies
- **THEN** the run lands at `<workspace>/runs/case-<slug>` as before

#### Scenario: A symlinked run set is refused before the first write

- **WHEN** `bsim init`, `bsim adopt`, the new-case route, or the settings route
  receives a workspace whose `runs/` is a symbolic link
- **THEN** it fails naming the link and its target, writes nothing through the
  link, and the link target is unchanged

#### Scenario: A non-directory run set path is refused

- **WHEN** `<workspace>/runs` exists as a regular file
- **THEN** the command fails naming the path, and no case directory or settings
  file is created beside it

### Requirement: A rejected init leaves the workspace unchanged

`bsim init` SHALL validate its workspace, slug, BP, run type, language, and
question before it creates any run-set file (the `runs/` directory,
`.gitignore`, or the run-set marker), and a rejected invocation SHALL leave the
workspace unchanged. The question SHALL be non-empty and a single line. The BP
SHALL be readable, not merely present and a file.

#### Scenario: Invalid input leaves a fresh workspace untouched

- **WHEN** `bsim init --workspace W --slug BAD_SLUG` runs against a workspace
  with no run set
- **THEN** it exits non-zero and `W/runs` does not exist

#### Scenario: An invalid question leaves a fresh workspace untouched

- **WHEN** `bsim init` runs with an empty or multi-line question against a
  workspace with no run set
- **THEN** it exits non-zero before creating `W/runs`, `.gitignore`, or the
  marker

#### Scenario: An unreadable BP leaves a fresh workspace untouched

- **WHEN** `bsim init` runs with a BP path that exists and is a file but cannot
  be read against a workspace with no run set
- **THEN** it exits non-zero before creating `W/runs`, `.gitignore`, or the
  marker

#### Scenario: Invalid input leaves an existing run set unchanged

- **WHEN** `bsim init` runs with an invalid slug, missing BP, unsupported run
  type, or invalid question against a workspace with an existing run set
- **THEN** it exits non-zero and the marker, `.gitignore`, and existing cases
  are byte-identical

#### Scenario: Concurrent init of one slug has one winner

- **WHEN** two `bsim init` processes create the same slug concurrently
- **THEN** exactly one case exists, the loser leaves no residue, and the
  winner's `state.json` is readable

### Requirement: A failed adopt leaves no partial case

`bsim adopt` SHALL copy a case through a staging directory and verify the copy
before the target becomes visible, and SHALL leave no `case-*` directory when
the copy or verification fails.

#### Scenario: A failed adopt leaves no partial case

- **WHEN** `bsim adopt` fails while copying or verifying the source
- **THEN** no `case-*` directory is created under `<workspace>/runs/`, no
  staging directory remains, and the source is unchanged

### Requirement: A case target is not a run-set directory

`bsim import`, `bsim migrate-case`, and `bsim restore` SHALL refuse a target that
is a run-set directory — a directory whose basename is `runs`, that carries the
run-set marker, or that contains a child run bundle — before writing or moving
anything. A case leaf such as `<workspace>/runs/case-x` SHALL remain accepted.

#### Scenario: Import into the run-set root

- **WHEN** an archive is imported with `<workspace>/runs` as the target
- **THEN** the command exits non-zero without writing `state.json` at the root

#### Scenario: Migrate or restore the run-set root

- **WHEN** `migrate-case` or `restore --to` names `<workspace>/runs`
- **THEN** it refuses and leaves the source/archive in place

#### Scenario: A case leaf still works

- **WHEN** the target is `<workspace>/runs/case-x`
- **THEN** the command proceeds as before

### Requirement: The setup registry preserves every profile record

`bsim setup` SHALL store a profile record as an own entry of the schema-2
registry for every profile name the writer accepts, including names that collide
with `Object.prototype` keys. Reading the registry SHALL return that record, and
removing it SHALL remove only that entry. When `setup.json` exists but holds
zero profile records, `bsim doctor` SHALL fail the `setup-record` check; a
registry that holds another profile SHALL keep the existing unselected-profile
warning.

#### Scenario: A prototype-key profile

- **WHEN** `bsim setup --profile __proto__` records an installed deployment
- **THEN** `$DSH_HOME/bizsim/setup.json` holds that profile's record and doctor
  reads it as the selected deployment

#### Scenario: Removing a prototype-key record

- **WHEN** `removeSetup` runs for a prototype-key profile that the registry holds
- **THEN** only that record is deleted and the other records remain

#### Scenario: An empty registry

- **WHEN** `setup.json` exists with `schema: 2` and `profiles: {}`
- **THEN** doctor exits non-zero with `FAIL setup-record` instead of PASS

### Requirement: Setup verifies the recorded CLI exists

`bsim setup` SHALL require `<profile>/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`
to resolve to a regular file before it writes the deployment record. A missing
path or a directory at that path SHALL fail setup with the path named, and setup
SHALL NOT write the record. A normal layer with a `cli.mjs` file SHALL record
the same fields as before, and `bsim doctor` SHALL keep its read-only
`pack-cli` check for a deployment that breaks after setup.

#### Scenario: A pack layer without the CLI

- **WHEN** the profile selects `dsh-bizsim-pack` and carries an installed
  manifest, but `scripts/bsim/cli.mjs` is missing
- **THEN** setup exits non-zero, names that path, and writes no setup record

#### Scenario: A directory at the CLI path

- **WHEN** `scripts/bsim/cli.mjs` is a directory
- **THEN** setup exits non-zero before writing and names the path

#### Scenario: A normal layer

- **WHEN** `scripts/bsim/cli.mjs` is a regular file
- **THEN** setup writes the record and doctor passes `pack-cli`

### Requirement: The resolved default home is a protected root

`bsim init` and `bsim setup` SHALL treat the resolved host home as a protected
root even when `BSIM_HOME` and `DSH_HOME` are unset; the spec's home precedence
falls back to `~/.dsh`. A workspace or case root at that home or its DSH-owned
subroots SHALL be refused before the first write.

#### Scenario: The default global home

- **WHEN** `DSH_HOME` and `BSIM_HOME` are unset and `HOME` points at an OS home
  with a `.dsh` directory, and `bsim init --workspace "$HOME/.dsh"` runs
- **THEN** it exits non-zero, names `$HOME/.dsh`, and creates no run set

#### Scenario: Setup with a local home

- **WHEN** `bsim setup --home H --workspace "$HOME/.dsh"` runs with
  `DSH_HOME`/`BSIM_HOME` unset
- **THEN** it refuses before writing the record and names the default home

#### Scenario: A sibling workspace

- **WHEN** the workspace is under the same OS home but outside `.dsh`
- **THEN** init creates the run and setup records it as before

#### Scenario: A DSH-owned subroot

- **WHEN** the target is under the resolved home's `profiles`, `sessions`,
  `bizsim`, or `workspace-documents`
- **THEN** init and setup refuse before the first write and name the subroot

#### Scenario: An explicit home

- **WHEN** `DSH_HOME` or `BSIM_HOME` names a home
- **THEN** a workspace inside that home is refused, and `portableCaseText`
  still rewrites only the explicitly named home

### Requirement: Every DSH-owned home is a protected root

`bsim init`, `bsim setup`, and the workspace/case-root guards SHALL protect every
DSH-owned home: the configured home (`BSIM_HOME` or `DSH_HOME`) and the default
`~/.dsh`. A case root or workspace inside any protected home, or its `profiles`,
`sessions`, `bizsim`, or `workspace-documents` subroot, SHALL be refused before
the first write. A home at or inside `~/.dsh` SHALL count as the global home for
the `--allow-global` check.

#### Scenario: A configured home and the default

- **WHEN** `DSH_HOME` names a custom home while `$HOME/.dsh` also exists, and
  `bsim init` or `bsim setup` names `$HOME/.dsh` as the workspace
- **THEN** it exits non-zero, names the default home, and writes no run set or
  setup record

#### Scenario: A nested home

- **WHEN** `bsim setup --home "$HOME/.dsh/nested"` runs without
  `--allow-global`
- **THEN** it exits non-zero, names the global home, and writes no setup record

#### Scenario: A custom home workspace

- **WHEN** the workspace is inside the configured home or under the OS home but
  outside any `.dsh` home
- **THEN** the configured-home refusal still applies, and the outside project
  still initializes

#### Scenario: Explicit global override

- **WHEN** `bsim setup --home "$HOME/.dsh" --allow-global` runs with a valid
  profile
- **THEN** the exact global home remains writable as before

### Requirement: Setup verifies the profile dependency and preset skills

`bsim setup` SHALL verify, before writing the deployment record, that the
selected profile manifest has `dsh-bizsim-pack` as an own `dependencies` entry
and that every installed preset role has at least one `SKILL.md` under
`presets/<role>/skills/`. A missing dependency or an empty/missing preset skill
root SHALL fail setup with the missing fact named, and setup SHALL write no
record. A normal install SHALL write the same record as before.

#### Scenario: A missing dependency

- **WHEN** the profile lists the pack in `dsh.profile.bundles` but its
  `dependencies` has no `dsh-bizsim-pack`
- **THEN** setup exits non-zero, names the missing dependency, and writes no
  setup record

#### Scenario: A missing preset skill root

- **WHEN** the installed pack has no `presets/` tree or a role with no `SKILL.md`
  under `skills/`
- **THEN** setup exits non-zero before writing, names the empty preset root, and
  writes no record

#### Scenario: A normal layer

- **WHEN** the profile dependency and every preset skill root are present
- **THEN** setup writes the record, and doctor keeps its read-only
  `pack-dependency` and `skill-root` checks

### Requirement: A fresh home inherits the user environment references

When the BizSim profile boots, the pack SHALL resolve each credential reference the
current home does not already resolve, from the user environment's credentials document
(`$BSIM_CREDENTIALS_HOME`, defaulting to the OS home's `.dsh`), and write it once into the
current home through the credential seam before the first screen. The copy SHALL be
one-way: the source document is read, never modified. A reference whose name the source
writes as a quoted YAML key SHALL resolve like a bare one.

#### Scenario: A fresh home learns the user environment references

- **WHEN** the profile boots on a DSH home whose store resolves none of the
  source's references, and the source home stores `DEEPSEEK_API_KEY`
- **THEN** the reference resolves from the fresh home's managed store, and the
  Web client renders no "Add API key" onboarding step

#### Scenario: Quoted keys in the source

- **WHEN** the source document writes `"DEEPSEEK_API_KEY"` or `'OPENROUTER_API_KEY'`
  as a quoted key under `refs:`
- **THEN** the reference is inherited like a bare key

#### Scenario: The user's own home

- **WHEN** the boot home is the source home (one home shares credentials across
  profiles)
- **THEN** no copy happens and the store is unchanged

### Requirement: Credential inheritance respects its boundaries

Inheritance SHALL copy references only, SHALL NOT overwrite a reference that
already resolves from the managed store, the launch environment, or either
`.env`, and SHALL NOT copy sign-in records. It SHALL NOT put a credential value
into a log, an error message, or a return value. A disabled switch, an absent or
over-readable source, a missing seam, or a refused write SHALL leave the boot
running with the store unchanged and name the condition once.

#### Scenario: An already resolved reference

- **WHEN** a reference already resolves from the managed store, the launch
  environment, or either `.env`
- **THEN** it is not overwritten, so an explicit `DEEPSEEK_API_KEY=… dsh` wins

#### Scenario: Sign-in records

- **WHEN** the source store also holds `records` (account grants, OAuth tokens)
- **THEN** no record is copied into the current home

#### Scenario: Boundaries that must not block a boot

- **WHEN** inheritance is switched off, the source document is absent or readable
  beyond its owner, the host provides no credential seam, or the seam refuses the
  write
- **THEN** the boot continues, the store is unchanged, and the condition is
  named once in the host log without a value

### Requirement: A command validates its flags and paths before acting

Every registered `bsim` command (and subcommand) SHALL declare its own flag schema
(boolean, valued, or removed) enforced by one shared parser before acting: boolean flags
SHALL NOT consume positionals, valueless valued flags and unknown flags SHALL exit 2
without coercing or side effects, and required positionals SHALL be present. Write targets
SHALL be judged by their own path, refusing symlinks with exit 2 and no filesystem change.

#### Scenario: A boolean flag before a positional

- **WHEN** `bsim adopt --move <caseDir> --workspace <project>` or `bsim trace --events <runDir>` runs
- **THEN** the positional path is preserved and the boolean flag is true

#### Scenario: A valueless valued flag on any registered command

- **WHEN** any command that declares a valued flag (such as `start --port`, `export <run> --out`, `restore <arch> --to`, `doctor --workspace`, `trace <run> --tail`, or `init --workspace`) is invoked with nothing (or another `--flag`) after that flag
- **THEN** it exits 2 naming the missing value and leaves the filesystem unchanged

#### Scenario: A missing positional

- **WHEN** `bsim adopt --workspace <project>` runs without a case directory
- **THEN** it exits 2 naming the missing argument and deletes nothing

#### Scenario: A symlinked write target

- **WHEN** a write target is a symlink that resolves outside the path being written
- **THEN** the command refuses, leaves the outside file unchanged, and does not replace the link

### Requirement: Run-set bootstrap files are created, never followed

The run set's `.gitignore` and `.bizsim.json` SHALL be created only as new regular
files. A symbolic link at either name SHALL be refused by name before the first
write, and nothing outside the workspace SHALL be created or modified. An
existing regular file SHALL be kept as-is.

#### Scenario: A dangling gitignore symlink

- **WHEN** `<workspace>/runs/.gitignore` is a symbolic link to a nonexistent
  outside path and `bsim init` runs
- **THEN** the command fails naming the link, the outside path is not created,
  and the link is unchanged

#### Scenario: A symlinked marker

- **WHEN** `<workspace>/runs/.bizsim.json` is a symbolic link and `bsim init`
  runs
- **THEN** the command fails naming the marker and writes nothing through it

#### Scenario: A first run still writes both once

- **WHEN** `runs/` has neither file
- **THEN** `bsim init` writes `.gitignore` and `.bizsim.json` once, and a second
  run keeps them unchanged

### Requirement: A command acts on the target it declares

A command SHALL act only on the target the caller names. An argument the command
does not declare SHALL be refused by name instead of being dropped, and a command
whose usage names a required target flag SHALL refuse to run without it. A case a
command creates or restores SHALL live inside a run set (`<workspace>/runs/`).

#### Scenario: An undeclared positional argument

- **WHEN** `bsim clean <path> --yes` runs (the command takes no positional)
- **THEN** it refuses naming the unexpected argument and touches no home

#### Scenario: A deleting command without its target flag

- **WHEN** `bsim clean --yes` runs with no `--home`
- **THEN** it refuses naming `--home` and removes nothing

#### Scenario: A restore target outside a run set

- **WHEN** `bsim restore <archived> --to <dir>` names a directory whose parent is
  not `runs`
- **THEN** it refuses and the archived case stays in place

#### Scenario: A migrate target outside a run set

- **WHEN** `bsim migrate-case <old> <dir>` names a directory whose parent is not
  `runs`
- **THEN** it refuses, creates nothing, and leaves the source intact

#### Scenario: A legal invocation

- **WHEN** a documented invocation names its targets (`clean --home`,
  `index --workspace`, `restore --to <workspace>/runs/case-x`)
- **THEN** the command behaves as before

### Requirement: Doctor reports the recorded mode and confinement

`bsim doctor` SHALL report the deployment's recorded `profileMode`, and SHALL
carry a warning (not an error) when a `shared` profile is not workspace-confined.
A missing record SHALL pass with a note.

#### Scenario: The recorded mode

- **WHEN** the setup record carries `profileMode`
- **THEN** a `mode` check names it

#### Scenario: A shared profile without confinement

- **WHEN** `profileMode` is `shared` and `workspaceConfined` is not true
- **THEN** a `confinement` check carries `level: warning` and names the risk

#### Scenario: A dedicated profile

- **WHEN** the profile is dedicated (or its mode is not recorded)
- **THEN** the confinement check passes and no warning is printed

### Requirement: The purge audit lands in the run set or the purge fails

`bsim purge` SHALL write its audit row to `<workspace>/runs/.archive/_audit.jsonl`
before deleting the case. A symbolic link or a non-regular file at that path SHALL
be refused by name before any write, nothing SHALL be created outside the run set,
and the archived case and its sidecar SHALL remain.

#### Scenario: A symlinked audit file

- **WHEN** `.archive/_audit.jsonl` is a symbolic link and `bsim purge` runs
- **THEN** the command refuses naming the file, writes nothing outside the run
  set, and keeps the case

#### Scenario: A swap between the check and the write

- **WHEN** the audit leaf becomes a symbolic link after the check
- **THEN** the write is refused without following it, and the case stays

#### Scenario: A non-regular audit file

- **WHEN** a directory occupies the audit path
- **THEN** the command refuses naming the path and keeps the case and sidecar

#### Scenario: A normal purge

- **WHEN** the audit path is absent or a regular file
- **THEN** the row is appended and the case is deleted as before

### Requirement: A case move judges the path components it was named

`bsim import`, `bsim migrate-case`, and `bsim restore` SHALL refuse before writing
when an existing path component they were named is a symbolic link, and SHALL
name the link and its target. A missing component SHALL be created as a real
directory. The named boundary SHALL be `<workspace>` for `migrate-case` and
`restore --to`, the archived case itself for `bsim restore <archived>`, and the
target's parent for `import`; a symlink above it SHALL NOT fail the command.

#### Scenario: A symlinked archived case

- **WHEN** `bsim restore <archived>` names a symbolic link inside `.archive`
- **THEN** the command refuses naming the link and its target, moves nothing, and
  the real case keeps its bytes and gains no restore audit row

#### Scenario: A symlinked import parent

- **WHEN** `bsim import <tar> <ws>/link/case-x` runs and `<ws>/link` is a symbolic link
- **THEN** the command refuses naming the link and its target, creates no case
  outside the named parent, and leaves no staging directory

#### Scenario: A missing import parent

- **WHEN** the import parent does not exist and every existing component above it
  is a real directory
- **THEN** the parent is created and the case lands there as before

#### Scenario: A symlinked restore or migrate workspace

- **WHEN** `bsim restore <archived> --to <ws>/link/runs/x` or
  `bsim migrate-case <old> <ws>/link/runs/x` runs and `<ws>/link` is a symbolic link
- **THEN** the command refuses, moves and copies nothing, and the archived case or
  the source case stays where it was

#### Scenario: A real target parent still works

- **WHEN** the same three commands run against a real `<workspace>/runs/<case>`
  whose workspace, runs, and leaf are real directories
- **THEN** the case is created or moved there as before

#### Scenario: An alias above the boundary is not a failure

- **WHEN** the workspace is reached through a symbolic link above `<workspace>`
  (for example an OS temp alias)
- **THEN** the command is judged only on the components below that alias, so the
  behavior does not depend on the operating system

### Requirement: Destructive CLI commands declare destructive mode and reject ambient defaults

`clean`, `uninstall`, `archive`, `restore`, and `purge` SHALL declare `destructive: true` on their command definitions and SHALL be verified by `document-only` (`no-ambient-default-in-destructive-cli`). Omitting their explicit target (`--home` or `<runDir>`) SHALL fail non-zero with zero filesystem mutation even when `DSH_HOME`, `BSIM_HOME`, or `BSIM_WORKSPACE` is configured.

#### Scenario: Destructive command omits explicit target with ambient env set

- **WHEN** `clean`, `uninstall`, `archive`, `restore`, or `purge` is invoked without its explicit target while `DSH_HOME`, `BSIM_HOME`, and `BSIM_WORKSPACE` point to populated directories
- **THEN** the command exits non-zero and leaves every ambient directory byte-identical

### Requirement: bsim adopt rejects overlapping source and target paths before staging

`bsim adopt` SHALL enable `checkOverlap: true` on `withCaseMove` so any target workspace inside the source case (or source inside the target) fails before `runs/` creation or staging copy.

#### Scenario: Target workspace inside source case is rejected cleanly

- **WHEN** `bsim adopt <src> --workspace <src>/subws --slug self` is invoked
- **THEN** the command exits `2` reporting `the target is inside the source`, does not create `<src>/subws/runs`, and leaves `<src>` intact

### Requirement: Archive restore refuses symlinked or non-object sidecar metadata

`readOptionalJson` and `restoreCase` SHALL treat only a missing sidecar (`ENOENT`/`ENOTDIR`) as absent (`null`), SHALL refuse symlinked or non-regular sidecar files, and SHALL reject `null`, array, or scalar JSON sidecars as `invalid archive sidecar` before moving any directory.

#### Scenario: Symlinked or non-object archive sidecar fails closed

- **WHEN** `<archived>.json` is a symlink or contains `null`, `[]`, or a JSON scalar during `bsim restore`
- **THEN** `restoreCase` throws an error matching `/invalid archive sidecar/` and leaves the archived case and sidecar untouched

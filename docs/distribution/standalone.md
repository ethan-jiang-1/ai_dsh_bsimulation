# Standalone: run the pack in its own home and profile

> Read when: you copy `packages/bizsim-pack` (or its tarball) to another machine
> and do not want to use this repository's dev environment.

The standalone deployment is one DSH home plus its named `bizsim` profile.
`bsim setup` ensures that profile exists (creating a bare web profile when it is
missing), verifies the pack is already a profile layer, and points the product at
the user's project workspace. It is not a second runtime; it calls the native
`dsh` profile and plugin commands.

## Layout

```text
<bizsim-home>/                 DSH_HOME for this install
  .credentials.yaml            DSH local credential store (0600 owner-only; inherited refs)
  profiles/bizsim/             web profile + installed pack (read-only)
  bizsim/setup.json            per-profile record: profile, pack identity, workspace, port
  sessions/                    DSH execution evidence
  workspace-documents/         DSH first-use workspace, not the project
<project>/                     the user's project workspace (user-owned)
  runs/                        run set: the only directory the product creates here
    case-<slug>/               one run bundle: state + artifacts
<somewhere>/dsh-bizsim-pack/   the copied pack or unpacked tarball (read-only during setup)
```

The pack is read-only, the profile is the launch composition, and the user's
project is the workspace. The product creates only `runs/` in the project; it
never creates a default case root or a second data directory.

## Bootstrap

The install is the host's own three commands: create the profile from the shipped
`web` template, the native plugin-add step, then `dsh --profile <p>`.
The spec is a registry name once published, a git address, or a local tarball
path (also accepted by the in-app **Plugins** page). Exact commands:
[README#install](../../README.md#install-in-five-minutes) and the
[manual](../../_dist/安装手册.md).

```sh
export DSH_HOME=/path/to/bizsim-home
dsh --profile bizsim --from-default-profile web --dump-config
# install the tarball with the command in README#install-in-five-minutes
dsh --profile bizsim --port 3132
```

`<version>` is the release version; the generated
[`_dist/安装手册.md`](../../_dist/安装手册.md) carries the current one. After the
profile restarts, `bsim setup` is optional: starting the product does not require
it, the Cases page offers `选择项目目录` when no workspace is registered, and it
never installs the pack.

`bsim setup`:

```sh
export DSH_HOME=/path/to/bizsim-home
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" setup \
  --profile bizsim \
  --workspace /path/to/project
```

1. refuses the global DSH home unless `--allow-global` is explicit;
2. refuses a home or workspace inside the pack, and a workspace inside the
   home, profiles, sessions, workspace-documents, or `bizsim` metadata;
3. resolves the home with DSH's rules (blank env is unset, `~` expands);
4. ensures the profile exists (a thin bootstrap that calls the native `dsh`
   profile commands only) and **verifies before writing** that the pack is
   already in `dsh.profile.bundles` and resolvable on disk; a clean profile
   without the pack fails here with the Plugins page / `dsh plugin add` command;
5. records `--workspace <dir>` when given; `--create` creates a missing project,
   while without it the project must already exist;
6. writes the per-profile `<home>/bizsim/setup.json` record and prints the start
   command.

Setup does not install the pack, add profile rows, or edit a profile patch. It
may create the bare web profile when it is missing, then requires the pack to be
a profile layer. There is no dedicated/shared mode: the Lead preset is selected
by the client at session creation (`agentPreset: 'lead'`), and
locale/Trajectory are user settings.
`--install`, `--from-tarball`, `--link`, `--profile-mode` and
`--confine-workspace` fail with the host command or the user-owned setting they
replace. Without `--workspace`, `BSIM_WORKSPACE`, or an existing record, setup
records no workspace and creates no data directory. It does not start a server,
bind a port, copy credentials, or write the pack.

## Start and inspect

```sh
export DSH_HOME=/path/to/bizsim-home
bsim="node $DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"   # setup prints this path
"$bsim" start --workspace /path/to/project --port 3132
bsim doctor --home "$DSH_HOME" --profile bizsim --workspace /path/to/project
```

`bsim start` is a thin bootstrap: it resolves the workspace when available, sets
`BSIM_WORKSPACE`, and spawns the native
`dsh --profile bizsim --port <n> --no-open` (forwarding signals and exit status).
Without a workspace it still starts and the page lets you pick a project folder.

`bsim doctor` checks the `dsh` binary, home/profile identity, `<home>/.credentials.yaml`
owner-only permissions (`0600`), pack version/digest, the official Agent Teams
profile refusal, workspace/run-set type and boundary, and port. It is read-only
and exits non-zero on an error (including over-permissive or symlinked
`.credentials.yaml`, without reading secret values). `bsim doctor
--data` prints every deployment path with its owner and deletion command;
`bsim clean --home <dir> [--profile <p>] --yes` removes only the setup record.

`bsim uninstall --home <dir> --profile <p>` deletes that profile's setup record
and prints the `dsh plugin --profile <p> remove dsh-bizsim-pack` command. It does
not edit a profile patch, and touches no workspace, run, or session file. A
0.3.x profile is cleaned once with `--legacy-rows`, which removes the four rows
0.3.x wrote (`workspace-controller`, `agent-preset-registry`, `locale`,
`ui-trajectory`) only while their text still matches; an edited row is named and
kept. It is idempotent.

## First run

```sh
bsim init --workspace /path/to/project --bp /path/to/bp.md --type quick_review \
  --question "Which entry should we fund?"
cd /path/to/project/runs/case-<slug>
./bin/bsim status .
```

`bsim init` creates `runs/`, the run-set marker and `.gitignore`, and one
`case-<slug>/` bundle with `state.json`, `RUN_RECORD.md`, and the intake frame.
It is an operator CLI action; in the Web UI, starting a new Lead session and
pasting a BP runs the same `bsim init` at H0 (`POST /bizsim/cases/new` remains
for CLI/tests). `bsim list --workspace /path/to/project` and
`bsim index --workspace /path/to/project` read the run set; the index is
derived.

A new Lead session is created on the **project workspace** (`header.cwd`), then
`POST /bizsim/session/enter` binds the run as its effective working directory.
The run is never registered as a DSH workspace. A session whose cwd is the run
is legacy and rejected. DSH's file sandbox is `workspace-write`, so the project
(and the run beneath it) is writable by the model; the project directory is the
one to open, not the run.

The **Cases** page reads registered project workspaces from DSH's `workspaces`
registry and offers both one-click `default-bsim-workspace` setup and the folder
picker when no cases are present, while Run settings falls back to
`GET /bizsim/workspace` (`BSIM_WORKSPACE` → the setup record → `null`) when no
session workspace is active. On a fresh home with an empty workspace registry
and no sessions, the pack bootstraps `<Documents>/deepseek-harness/default-bsim-workspace`
(or an existing valid `BSIM_WORKSPACE` / setup workspace; override the leaf
directory name per profile via `bizsim-hitl-answerer`
`config.defaultWorkspace.directoryName` in `cordis.patch.yml` or
`BSIM_DEFAULT_WORKSPACE_DIR`; disable with `BSIM_AUTO_DEFAULT_WORKSPACE=0`) via
`ctx.workspaceRegistry` so first launch lands in an isolated BizSim workspace
with full `runs/_run-settings.json` and interface `locale` sync instead of DSH's
generic `default-workspace`. Existing homes that already opened DSH's generic
`default-workspace` keep their files and cases untouched and receive a one-click
switch button in Cockpit Settings and Cases.
`bsim list` and `bsim index` resolve `--workspace` → `BSIM_WORKSPACE` → the
setup record (when `DSH_HOME`/`BSIM_HOME` is set) → the nearest ancestor whose
`runs/` qualifies, and fail with the three next commands when none resolves;
`bsim start` uses the same order when available and still launches without one,
while `bsim doctor` checks `--workspace` → `BSIM_WORKSPACE` → `setup.json`
without an ancestor walk.

An old case root is not a discovery source. Copy one run in with
`bsim adopt /old/cases/case-x --workspace /path/to/project`; the source is
unchanged unless `--move` is passed, and the copy records
`logs/migration.json`.

## Limits

- **Single-user Web.** The launch URL is a process credential; do not share a
  running server as a multi-user service. Shared Web/tenant access is a
  non-goal; use a reverse proxy with its own authentication if you need one.
- **Local execution evidence.** The DSH session log lives under `$DSH_HOME`.
  Moving a run to another home lets you read, check, and continue it with a
  compatible pack, but `publish` cannot re-prove the original present record.
- **Pack version.** A v10+ run (current schema: v11) records `agent_pack`. A
  same-schema behavior-digest drift warns on read and fails closed on write
  until `bsim accept-pack <run>` records explicit acceptance (or `bsim
  migrate-case <old> <new>` copies the run forward); an unsupported schema
  requires installing the recorded pack or starting a new run.
- **Profile ownership.** There is no dedicated/shared mode. `bsim setup` may
  create the bare web profile if it is missing, then requires the pack to be a
  profile layer; it never installs the pack and never writes a preset, locale,
  workspace-confinement or other profile row. The Lead preset is selected by
  the client at session creation (`agentPreset: 'lead'`); locale and Trajectory
  are user settings. A user who wants the home-workspace rule configures the
  host row directly.
- **Registry publication.** The pack is not on npm yet; the Plugins page accepts
  a local tarball/absolute path, and the package-name form becomes available
  after publication.
- **Historical (pre-0.4.0).** 0.1.5 moved the default preset and Chinese locale
  from the bundle into setup; 0.4.0 removed those writes again. `--profile-mode`
  and `--confine-workspace` are removed and fail with the user-owned setting
  they replace. Older notes that describe setup adding Lead/Chinese rows are
  historical, not the current contract.
- **No provider credentials in the pack.** Configure the model/provider through
  DSH settings or the environment as usual.
- **No `--patch` direct start.** Preset skill roots and bundle rows assume an
  installed package; use the profile path above.

## See also

- Install and tarball: [release](release.md)
- Dev isolation: [dev-environment](../engineering/dev-environment.md)
- Pack README: [packages/bizsim-pack/README](../../packages/bizsim-pack/README.md)
- Run manual: [scaffold/AGENTS](../../packages/bizsim-pack/scaffold/AGENTS.md) (pack `scaffold/`)
- Data card: [data-and-storage](../architecture/data-and-storage.md)

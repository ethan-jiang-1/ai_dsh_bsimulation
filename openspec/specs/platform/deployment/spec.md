# platform/deployment Specification

## Purpose

Define local deployment of the BizSim pack: isolated DSH home and web profile setup, read-only environment doctor and data inventory, workspace vs run-set separation, `bsim start`/`clean`/`uninstall`, run-local CLI resolvers, case creation/adoption/archival containment, and destructive CLI flag/path guards. Excludes host credential inheritance (`platform/host-boundary`) and release packaging (`platform/distribution`).

## Requirements

### Requirement: Setup validates the profile and records an installed deployment

`bsim setup` SHALL resolve the DSH home and optional workspace, refuse `~/.dsh` without `--allow-global`, refuse protected roots and non-profile dirs, and verify `dsh-bizsim-pack` in `dsh.profile.bundles` + `dependencies`, regular `cli.mjs`, and preset `SKILL.md` roots before writing `$DSH_HOME/bizsim/setup.json`. It SHALL NOT install packages, edit profile patches, accept retired flags, or leave a created workspace on failure.

#### Scenario: Valid installed profile records deployment without touching profile patch

- **WHEN** `bsim setup --home <dir> --profile bizsim --workspace <ws>` runs on an installed web profile outside protected roots
- **THEN** only `$DSH_HOME/bizsim/setup.json` is written, the profile patch is byte-identical, and a start command is printed

#### Scenario: Missing pack layer, dependency, CLI, skill root, or unsafe directory fails before writing

- **WHEN** the profile lacks `dsh-bizsim-pack` in `dsh.profile.bundles` or `dependencies`, lacks `scripts/bsim/cli.mjs`, has an empty preset `skills/` root, targets a non-profile directory, targets `~/.dsh` without `--allow-global`, or passes a removed flag (`--install`, `--from-tarball`, `--link`, `--profile-mode`, `--confine-workspace`)
- **THEN** setup exits non-zero naming the condition and writes no record or workspace

### Requirement: Doctor reports environment readiness and data inventory

`bsim doctor` SHALL verify read-only home, profile, pack roster/dependency, `@deepseek-ai/dsh-web-app` (`web-surface`), preset `SKILL.md` roots, pack digest, `0600` `.credentials.yaml` (no secret prints), workspace writability, TCP port, and DSH binary. Version upgrades and missing `file:`/`link:` dependency sources (`pack-source`, advising `dsh plugin remove` before upgrade) SHALL warn; tampered digests fail. `doctor --data` SHALL print complete inventory rows.

#### Scenario: Clean setup and --data inventory pass while missing Web surface, skills, or loose credentials fail

- **WHEN** `bsim doctor` and `bsim doctor --data` run on a clean deployment versus one with missing `@deepseek-ai/dsh-web-app`, empty preset `skills/`, tampered digest, or world-readable `.credentials.yaml`
- **THEN** clean setups exit 0 with complete inventory rows (home, credentials, setup record, workspace, run set, sessions, profile, patch, pack, CLI), while each defect exits non-zero naming the failing check without writing or printing secrets

#### Scenario: Missing local tarball dependency source emits a non-fatal upgrade warning

- **WHEN** `bsim doctor` inspects a profile whose `dependencies['dsh-bizsim-pack']` points to a missing `file:` or `link:` target on disk versus an existing local target
- **THEN** the missing target emits a `pack-source` `warning` naming `dsh plugin --profile <profile> remove dsh-bizsim-pack` while keeping `doctor` exit code 0 when runtime checks pass, and the existing target passes `pack-source`

### Requirement: Case creation writes atomically under the workspace run set

`bsim init` and `POST /bizsim/cases/new` SHALL validate workspace boundaries, slug, readable bounded BP, run type, language, and non-empty single-line question before creating any run-set file (`runs/`, `.gitignore`, `.bizsim.json`). Creation SHALL exclusively reserve `case-<slug>` under `<workspace>/runs/`, clean up only its own staging on failure, reject concurrent/taken slugs without touching existing cases, and refuse legacy `BSIM_CASES`/`--data`/`casesRoot`.

#### Scenario: Invalid input leaves workspace untouched and concurrent init has one winner

- **WHEN** `bsim init` or `POST /bizsim/cases/new` receives an invalid slug, unreadable BP, multi-line question, or two concurrent requests for the same slug
- **THEN** invalid requests leave no `runs/` or partial files, and concurrent requests yield exactly one intact case

### Requirement: Case data stays outside the pack and DSH-owned roots

A run bundle SHALL live inside a user-owned workspace outside the pack root and outside every DSH-owned home (configured `BSIM_HOME`/`DSH_HOME`, default `~/.dsh`, and their `profiles`/`sessions`/`bizsim`/`workspace-documents` subroots; homes inside `~/.dsh` count as global). `BSIM_CASES` and `casesRoot` SHALL fail with a removal message (`bsim adopt` is the explicit import path). Reinstalling or removing the pack SHALL NOT delete cases.

#### Scenario: Protected homes and legacy case roots are refused before the first write

- **WHEN** `bsim init` or `bsim setup` targets `$HOME/.dsh` (even when another `DSH_HOME` is set), a DSH subroot, the pack root, or sets `BSIM_CASES`
- **THEN** the command exits non-zero before writing and names the separation or removal rule

### Requirement: Clean and uninstall remove only deployment metadata

`bsim clean --home <dir> [--profile <name>] --yes` and `bsim uninstall --home <dir> --profile <p>` SHALL delete only deployment metadata under `$DSH_HOME/bizsim`, leaving cases, sessions, workspaces, profiles, installed pack, and profile patches untouched. `clean` SHALL require `--yes` and refuse global/outside homes; `uninstall` SHALL be idempotent, print `dsh plugin --profile <p> remove dsh-bizsim-pack`, and touch untouched pre-0.4 setup rows only with `--legacy-rows`.

#### Scenario: Clean and uninstall preserve user data and profile patches

- **WHEN** `bsim clean --home <dir> --yes` or `bsim uninstall --home <dir> --profile bizsim` runs alongside active cases and sessions
- **THEN** only the setup record is removed, cases and profile patches remain byte-identical, and missing `--yes` on `clean` fails without modifying disk

### Requirement: The setup record is a per-profile registry

`$DSH_HOME/bizsim/setup.json` SHALL store one own entry per profile under a `schema: 2` registry (`profiles: {<name>: record}`), preserving prototype-key profile names (`__proto__`, etc.). `bsim setup` and `bsim clean --profile` SHALL mutate only the selected profile while upgrading readable schema-1 records in place. `bsim doctor` SHALL fail `setup-record` on an empty `profiles: {}` registry and report another profile's legacy record without substituting it.

#### Scenario: Multi-profile and prototype-key registries stay isolated

- **WHEN** setup records multiple profiles (including a prototype-key name) and cleans one, or doctor inspects an empty `profiles: {}` registry
- **THEN** sibling entries remain intact, prototype keys round-trip safely, and an empty registry fails `setup-record`

### Requirement: Case archive, restore, and purge stay contained in the run set

The case archive SHALL live under `<workspace>/runs/.archive/<basename>__<utc>/` with sidecar `<basename>__<utc>.json` (hidden from `list`/`index`). `bsim restore` SHALL reject symlinked, non-regular, or non-object sidecars as `invalid archive sidecar`, keep default restores directly under `<workspace>/runs`, and refuse existing targets. `bsim purge` SHALL append its audit row to regular `.archive/_audit.jsonl` (refusing symlinks/dirs) before deleting.

#### Scenario: Archive containment, sidecar validation, and atomic purge audit

- **WHEN** `bsim restore` sees a symlinked/non-object sidecar or traversal basename, or `bsim purge` sees a symlinked `_audit.jsonl`
- **THEN** the command fails closed naming the violation and leaves the archived case, sidecar, and outside paths untouched

### Requirement: One workspace resolver separates workspace roots from run sets

One shared workspace resolver (used across CLI commands and host routes) SHALL resolve `--workspace`, `BSIM_WORKSPACE`, setup `workspace.path`, then nearest qualifying ancestor. Passing a run set (`<project>/runs`) or run bundle as `--workspace`, passing a valueless `--workspace`, hitting a symlinked/non-directory `runs/`, or targeting `runs/` as a case leaf in `import`/`migrate-case`/`restore` SHALL fail naming the parent project or link before any read or write.

#### Scenario: Run sets, run bundles, and symlinked runs directories are refused consistently

- **WHEN** any read, write, or case-transfer command receives `<project>/runs` as `--workspace`, `<project>/runs` as a case leaf target, or a symlinked `<workspace>/runs`
- **THEN** it exits non-zero naming the parent workspace or link and reads/writes nothing through it

### Requirement: bsim start resolves a workspace and launches the native profile

`bsim start` SHALL resolve the workspace from `--workspace`, `BSIM_WORKSPACE`, then the selected setup record, and exec native `dsh --profile <p> --port <n>` with `BSIM_WORKSPACE` when resolved (still launching without a workspace if unresolved). It SHALL support `--dry-run`, validate TCP port ranges before spawning, forward termination signals, propagate child exit status, and SHALL NOT create profiles or write runs.

#### Scenario: Dry-run launch and invalid port refusal

- **WHEN** `bsim start --workspace W --port 3210 --dry-run` runs versus `--port 99999`
- **THEN** `--dry-run` prints resolved workspace, profile, port, and argv without spawning, while invalid ports exit non-zero before spawning

### Requirement: Run-local CLI resolvers agree on branch order and report their branch

Both run-local resolvers (`bin/bsim` and `bin/bsim.mjs` / `bin/bsim.cmd`) SHALL resolve the CLI in identical branch order (`BSIM_PACK`, then `PATH`, then repository fallback when present) and SHALL print `bsim: branch=<name> cli=<absolute path>` and exit 0 on `--which` without reading or requiring a run (`DIRECT` when the pack CLI is invoked directly).

#### Scenario: Resolvers match branch precedence and --which reports without a run

- **WHEN** `./bin/bsim --which`, `node bin/bsim.mjs --which`, or direct `cli.mjs --which` runs under `BSIM_PACK`, `PATH`, or fallback conditions
- **THEN** both resolvers name the exact same branch and CLI path and exit 0 without touching any run

### Requirement: Case adopt and move validate paths and leave no partial state

`bsim adopt` SHALL reject overlapping source and target paths (target workspace inside source case or vice versa) before staging, copy through a staging directory, verify before exposing the target, and leave no partial `case-*` or staging directory on failure. `bsim import`, `migrate-case`, and `restore` SHALL inspect every named path component below the workspace/archive/parent boundary, refusing symlinks by name before writing while tolerating OS-level symlink aliases above the boundary.

#### Scenario: Overlapping adopt, failed copy, and symlinked components fail cleanly

- **WHEN** `bsim adopt` targets a workspace inside the source or fails mid-copy, or `import`/`migrate-case`/`restore` hits a symlinked component inside its boundary
- **THEN** the command fails closed with zero partial target or staging residue and leaves source/outside files intact

### Requirement: CLI commands enforce flag/target schemas and destructive guards

Every registered `bsim` command SHALL enforce its flag schema before acting (boolean flags never consume positionals; valueless/unknown flags, unexpected positionals, and symlinked targets exit 2 without side effects). Destructive commands (`clean`, `uninstall`, `archive`, `restore`, `purge`) SHALL declare `destructive: true` and fail non-zero with zero filesystem mutation when their explicit target is omitted, even with `DSH_HOME`/`BSIM_HOME`/`BSIM_WORKSPACE` set.

#### Scenario: Malformed flags and omitted destructive targets fail closed with ambient env set

- **WHEN** any command receives an unexpected positional or valueless valued flag, or a destructive command omits its explicit target while `DSH_HOME`/`BSIM_WORKSPACE` are set
- **THEN** it exits non-zero and leaves every ambient directory byte-identical

### Requirement: Run-set bootstrap files are created without following symlinks

`<workspace>/runs/.gitignore` and `<workspace>/runs/.bizsim.json` SHALL be created only as new regular files (preserving existing regular files). A symbolic link (including a dangling symlink) at either path SHALL be refused by name before writing, creating or modifying nothing outside the workspace.

#### Scenario: Dangling bootstrap symlink is refused before writing

- **WHEN** `<workspace>/runs/.gitignore` or `.bizsim.json` is a symbolic link and `bsim init` runs
- **THEN** init fails naming the link and writes nothing at the link target

### Requirement: The pack bundle patch hides host-only tab chrome

The pack's `cordis.patch.yml` SHALL declaratively disable the 25 non-BizSim host UI and developer chrome rows while keeping core business surfaces, runtime engines (`permission`, `goal`, `goal-round-driver`, `shortcuts`), and delivery tools (`ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`) enabled and overridable by user profile patches.

#### Scenario: The composed profile hides the chrome class and keeps business surfaces

- **WHEN** the pack patch composes over the upstream base + web-app bundles
- **THEN** `ui-plugin-manager`, `ui-schedule`, `entry-customization`, `ui-sidebar-terminal`, `ui-trajectory`, `ui-agent-preset`, `ui-permission`, `ui-goal`, `ui-plan`, `ui-jobs`, `ui-cordis`, `ui-workflow-run`, `ui-skill`, `session-log-download`, `command-feedback`, `ui-message-feedback`, `ui-settings-plugins`, `ui-settings-plugin-inventory`, `ui-settings-shell`, `ui-settings-agent-loop`, `ui-settings-subagent`, `ui-settings-web-search`, `ui-shortcuts`, `ui-settings-session-log`, and `ui-sidebar-files` are disabled, `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace`/`permission`/`goal`/`goal-round-driver`/`shortcuts`/`ui-deliverables`/`ui-open-in-app`/`ui-sidebar-documentpreview`/`ui-user-questions`/`ui-subagent`/`agent-preset-registry` stay enabled, and the composition warns on no unmatched row id

#### Scenario: A user patch re-enables the Trajectory tab

- **WHEN** a user profile patch sets `- id: ui-trajectory` with `disabled: false`
- **THEN** the composed profile shows the host Trajectory tab again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-agent-preset

- **WHEN** a user profile patch sets `- id: ui-agent-preset` with `disabled: false`
- **THEN** the composed profile shows the preset selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-permission

- **WHEN** a user profile patch sets `- id: ui-permission` with `disabled: false`
- **THEN** the composed profile shows the permission selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables a newly purified UI chrome row

- **WHEN** a user profile patch sets `- id: ui-sidebar-files` or `- id: ui-goal` with `disabled: false`
- **THEN** the composed profile shows that row again while the other hidden rows stay hidden

# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Setup creates an isolated home and web profile`
- TO: `### Requirement: Setup records an installed deployment`
- FROM: `### Requirement: Uninstall removes the product's profile rows and record`
- TO: `### Requirement: Uninstall removes the deployment record only`

## REMOVED Requirements

### Requirement: Setup confines the first-use workspace to the standalone home

Reason: setup no longer writes the `workspace-controller` row. The first-use
workspace is DSH's own default; the page asks the user for the project, and a
deployer who wants a different root configures the host row directly.

### Requirement: Setup can install a release tarball

Reason: installation belongs to the host channel (Plugins page / `dsh plugin`).
Setup records an already installed deployment; it refuses before writing when the
pack is not a profile layer.

### Requirement: Setup claims a profile only when it is the product's own

Reason: the product no longer writes profile rows, so it no longer needs an
ownership guess. A profile is always the user's.

### Requirement: A dedicated profile hides the host Trajectory tab

Reason: the tab is a host UI setting. The product does not write
`ui-trajectory`; a user or deployer who wants it hidden edits the profile.

## MODIFIED Requirements

### Requirement: Setup records an installed deployment

`bsim setup` SHALL resolve the home and profile, ensure the profile exists (a
thin bootstrap that calls the native `dsh` profile commands only), and verify
that the pack is already a profile layer (`dsh.profile.bundles`) and resolvable
on disk. Only after both checks pass SHALL it write the per-profile deployment
record with the workspace, port, pack identity and start command. It SHALL NOT
install a package, create or edit a profile patch, add a product default preset,
locale, workspace-controller or Trajectory row, or write any file into the
profile. `--install`, `--from-tarball`, `--link`, `--profile-mode` and
`--confine-workspace` SHALL fail with the host command or the user-owned setting
they replace.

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
- **THEN** it exits non-zero before writing the record or any profile file, and
  names the Plugins page and `dsh plugin --profile bizsim add <spec>`

#### Scenario: An installed profile is recorded

- **WHEN** the pack is in the roster and its directory exists
- **THEN** setup writes only `$DSH_HOME/bizsim/setup.json` and the profile patch
  is byte-identical before and after

#### Scenario: A removed install flag

- **WHEN** `--install`, `--from-tarball`, `--link`, `--profile-mode` or
  `--confine-workspace` is passed
- **THEN** setup exits non-zero with the host command or the user-owned setting,
  and writes nothing

### Requirement: Uninstall removes the deployment record only

`bsim uninstall --home <dir> --profile <p>` SHALL delete only that profile's
deployment record and SHALL print the
`dsh plugin --profile <p> remove dsh-bizsim-pack` command. It SHALL NOT edit a
profile patch by default, and SHALL NOT delete a workspace, run, session or the
installed pack. `--legacy-rows` SHALL remove the four rows written by 0.3.x
(`workspace-controller`, `agent-preset-registry`, `locale`, `ui-trajectory`) only
while their block text still equals what 0.3.x wrote, name any edited row it
keeps, and be idempotent.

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

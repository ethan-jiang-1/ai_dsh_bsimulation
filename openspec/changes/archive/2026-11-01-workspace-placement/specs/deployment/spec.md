# Spec Delta — deployment

## REMOVED Requirements

### Requirement: Setup defaults the case root outside the DSH home

**Reason**: There is no case root. Setup records a default workspace instead;
the run set is `<workspace>/runs/` and is never a second configured root.

**Migration**: `bsim setup --workspace <dir>` records `workspace`; an existing
record's `casesRoot` is read only so `bsim adopt` and `bsim doctor` can offer a
move. Nothing is moved automatically.

### Requirement: Case-root discovery consults the setup record

**Reason**: Discovery resolves a workspace (or an explicit run set), not a case
root. Keeping the old order would let `bsim list` report a directory the product
no longer writes.

**Migration**: the new order is explicit path, `BSIM_WORKSPACE`, the record's
`workspace`, the nearest qualifying ancestor, then a failure that names the
three commands. `BSIM_CASES` remains a read-only run-set override in 0.2.x.

## ADDED Requirements

### Requirement: Setup resolves the default workspace

`bsim setup` SHALL resolve a default workspace from `--workspace`, then
`BSIM_WORKSPACE`, then the selected setup record, and SHALL record it as
`workspace {path}` on that profile's entry. Without any of the three it SHALL
record no workspace and create no data directory. It SHALL refuse a path that is
missing, a file, or inside the pack, the home, or a DSH-owned root.

#### Scenario: An explicit workspace

- **WHEN** `bsim setup --home H --profile bizsim --workspace W` runs and `W` is
  an existing directory outside the protected roots
- **THEN** `setup.json#profiles.bizsim.workspace.path` is `W` and no case root is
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

`bsim list`, `bsim index`, and `bsim doctor` SHALL resolve one target in the
order explicit path, `BSIM_WORKSPACE`, the selected setup record's `workspace`,
then the nearest ancestor directory whose `runs/` qualifies as a run set, and
SHALL fail with the three actionable commands when none resolves. More than one
profile record with no explicit target SHALL fail and name the profiles.

#### Scenario: An explicit workspace

- **WHEN** `bsim list --workspace W` runs and `W/runs` is a run set
- **THEN** it lists the runs under `W/runs`

#### Scenario: An explicit run set

- **WHEN** `bsim list /tmp/cases` names a directory whose children hold
  `state.json`
- **THEN** it lists those runs, so a legacy root stays readable

#### Scenario: From inside a run

- **WHEN** `bsim list` runs in `<ws>/runs/case-x/basis` with no flag or env
- **THEN** the resolved workspace is `<ws>` and the lists are its runs

#### Scenario: Nothing resolves

- **WHEN** no explicit path, environment value, record, or qualifying ancestor
  exists
- **THEN** the command exits non-zero and prints `--workspace`,
  `BSIM_WORKSPACE`, and `bsim setup --workspace` as the next steps

## MODIFIED Requirements

### Requirement: Case data stays outside the pack

A run bundle SHALL live inside a user-owned workspace, outside the pack root and
outside `$DSH_HOME`. Setup SHALL record the workspace rather than a data root,
and `bsim init` SHALL refuse a workspace inside the pack, the home, or a
DSH-owned root. Reinstalling or removing the pack SHALL NOT delete a run.

#### Scenario: Setup default

- **WHEN** setup runs without `--workspace`, `BSIM_WORKSPACE`, or a prior record
- **THEN** it records no workspace and creates no data root

#### Scenario: Environment override

- **WHEN** `BSIM_CASES` names a directory whose children hold `state.json` and no
  positional root is given
- **THEN** `bsim list` reports those cases

#### Scenario: A workspace outside the app home

- **WHEN** a workspace under the OS home but outside `$DSH_HOME` is used
- **THEN** the run bundle is created under `<workspace>/runs/` and survives a
  pack reinstall

#### Scenario: A legacy root stays readable

- **WHEN** `BSIM_CASES` names an old case root and no workspace is given
- **THEN** `bsim list` still reports those cases

#### Scenario: Pack reinstall

- **WHEN** the pack is removed and reinstalled in the profile
- **THEN** the workspace, the run set, and every run still exist

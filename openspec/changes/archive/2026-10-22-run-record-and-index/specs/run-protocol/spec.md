## ADDED Requirements

### Requirement: A run carries a write-once identity record

`bsim init` SHALL write `RUN_RECORD.md` once with `run_id`, `run_schema_version`, `created_with`, `created_at`, `run_type`, and `bp_sha256`. `bsim` SHALL NOT rewrite it. The structure gate SHALL fail when the record disagrees with `state.json`. A run without `run_schema_version` SHALL be legacy and SHALL NOT be required to have a record.

#### Scenario: A new run has a matching record

- **WHEN** `bsim init` creates a run
- **THEN** `RUN_RECORD.md` has the six identity fields and the structure gate passes

#### Scenario: The record disagrees with state

- **WHEN** `RUN_RECORD.md` names a different `run_id` or `bp_sha256`
- **THEN** the structure gate fails and names the field

#### Scenario: A legacy run has no record

- **WHEN** `state.json` has no `run_schema_version` and `RUN_RECORD.md` is absent
- **THEN** the structure gate does not require the record

### Requirement: Runs are listed without selecting a latest

`bsim list` SHALL print every run bundle under the given root with `run_id`, `run_type`, `phase`, `status`, `run_schema_version`, `updated_at`, and the current question or `(H0 pending)`. `--json` SHALL print the same rows. It SHALL NOT choose a latest run and SHALL NOT write state.

#### Scenario: Two runs

- **WHEN** `bsim list` sees two bundles
- **THEN** both rows appear and neither is marked latest

#### Scenario: A probe workspace

- **WHEN** a directory has no `state.json`
- **THEN** `bsim list` skips it and does not fail

#### Scenario: A renamed directory

- **WHEN** the directory basename differs from `state.run_id`
- **THEN** `bsim status` warns and `bsim list` still reports `state.run_id`

### Requirement: The run index is derived data

`bsim index` SHALL regenerate `<runsRoot>/INDEX.md` from the run records and current state. It SHALL NOT write `state.json` or `CURRENT.md`, and the index SHALL name itself non-authoritative.

#### Scenario: The index is regenerated

- **WHEN** `bsim index <runsRoot>` runs over two bundles
- **THEN** `INDEX.md` lists both and both `state.json` files are unchanged

#### Scenario: The index is not state

- **WHEN** a reader opens `INDEX.md`
- **THEN** it says the current state is `state.json` and the index is derived

### Requirement: Legacy runs keep their contract

A run without `run_schema_version` SHALL be evaluated only by gates whose `min_schema` is not above its version. A skipped gate SHALL be reported as `legacy: skipped <gate> (requires vN)` and SHALL NOT count as PASS. `bsim advance` SHALL use the applicable gate set. No migration SHALL rewrite an existing run.

#### Scenario: A newer gate on a legacy run

- **WHEN** `bsim check --gate record` runs on a run without `run_schema_version`
- **THEN** it prints `LEGACY`, not `PASS`, and the structure gate still runs its old checks

#### Scenario: The advance set is filtered

- **WHEN** a legacy run requests an advance whose target includes a newer gate
- **THEN** the newer gate is not evaluated and the old gates decide the transition

#### Scenario: A new run is not legacy

- **WHEN** a run has `run_schema_version: 1`
- **THEN** the record gate is evaluated normally

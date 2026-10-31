# Spec Delta — deployment

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL verify the recorded home, profile, pack identity, root
directories, workspace or run-set type and boundary, workspace confinement, and
port against the live deployment, report the DSH binary/mode/composition, and
exit 0 only when no error remains; it SHALL NOT write or install anything.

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

### Requirement: Doctor exposes the deployment data inventory

`bsim doctor --data` SHALL print one row per deployment fact — home, profile,
setup record, workspace, run set, legacy cases root, workspace documents,
sessions, installed pack, profile patch — with its path, existence, file mode
when it exists, owner, and delete instruction. It SHALL NOT write. `--json`
SHALL carry the same rows under `data`. It SHALL warn when data lives inside
`$DSH_HOME`.

#### Scenario: A clean deployment

- **WHEN** setup completed with a workspace and `bsim doctor --data` runs
- **THEN** every row names a path and an owner, the workspace and run-set rows
  are present, and the exit code is zero

#### Scenario: A case root inside the home

- **WHEN** a legacy `setup.json#casesRoot` is `<home>/cases`
- **THEN** doctor prints `WARN cases-root-in-home` and names the deletion risk

#### Scenario: A missing record

- **WHEN** the home has no setup record
- **THEN** `doctor --data` reports the record as absent without failing the
  whole deployment check

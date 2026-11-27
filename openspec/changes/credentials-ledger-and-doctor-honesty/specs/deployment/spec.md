## REMOVED Requirements

### Requirement: Doctor reports the recorded mode and confinement

**Reason**: `0.4.0` removed `--profile-mode` and `--confine-workspace`; printing `PASS confinement: a dedicated profile confines the workspace` claimed a boundary that the product neither configures nor verifies.
**Migration**: Configure DSH `permission` or `workspace-controller` rows directly in the profile patch when host confinement is needed; `bsim doctor` checks real deployment files and `<home>/.credentials.yaml` permissions instead.

## MODIFIED Requirements

### Requirement: Doctor reports environment readiness

`bsim doctor` SHALL verify the recorded home, profile, package dependency, `dsh.profile.bundles` roster, installed pack identity, `<home>/.credentials.yaml` owner-only file permissions, workspace or run-set boundary, and port against the live deployment, plus the DSH binary. It SHALL exit 0 only when no error remains and SHALL NOT write or read secret values. Version upgrades warn; recorded `dsh` and symlinked homes pass.

#### Scenario: A clean setup

- **WHEN** setup completed and its recorded paths and identity match the live state
- **THEN** `bsim doctor` exits 0, reports `credentials`, `profile`, pack version, workspace or run set, and port, and emits neither `mode` nor `confinement`

#### Scenario: Over-permissive or symlinked credential store

- **WHEN** `<home>/.credentials.yaml` is a symbolic link, or on POSIX carries group/world permissions (`mode & 0o077` non-zero)
- **THEN** `bsim doctor` exits non-zero with `FAIL credentials` naming `chmod 600` (or the non-regular file) without printing any secret value

#### Scenario: Owner-only or absent credential store

- **WHEN** `<home>/.credentials.yaml` is absent or is a regular file with `0600` owner-only permissions
- **THEN** `bsim doctor` reports `PASS credentials` without reading secret contents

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

- **WHEN** the recorded workspace or `workspaceDocuments` is a file, or a setup-owned run set is missing
- **THEN** doctor exits non-zero and names the path and the expected directory

#### Scenario: Invalid CLI port

- **WHEN** `--port` is not an integer from 1 through 65535
- **THEN** doctor exits non-zero with a `FAIL port` line, not a raw Node error

#### Scenario: A version-changing upgrade

- **WHEN** the installed pack version differs from `setup.json#pack` and the digest changed with it
- **THEN** doctor reports a warning and exits 0

#### Scenario: A custom host

- **WHEN** setup recorded a `dsh` path outside `PATH` and doctor runs without `--dsh`
- **THEN** doctor probes the recorded host and passes

#### Scenario: A symlinked home

- **WHEN** `--home` names a symlink to the recorded home
- **THEN** the home check passes

### Requirement: Doctor exposes the deployment data inventory

`bsim doctor --data` SHALL print one row per deployment fact — home, credentials, setup record, workspace, run set, sessions, profile, profile patch, installed pack, CLI — with its path, existence, file mode when present, owner, and delete instruction. It SHALL NOT write. `--json` SHALL carry the same rows under `data`, and data inside `$DSH_HOME` SHALL warn.

#### Scenario: A clean deployment

- **WHEN** setup completed with a workspace and `bsim doctor --data` runs
- **THEN** every row (including `credentials` at `<home>/.credentials.yaml`) names a path, an owner, and a retention/deletion note, and the exit code is zero

#### Scenario: A legacy casesRoot record

- **WHEN** a setup record still carries `casesRoot` and no workspace
- **THEN** doctor reports no workspace and does not treat `casesRoot` as a run set; the record is not a discovery source

#### Scenario: A missing record

- **WHEN** the home has no setup record
- **THEN** `doctor --data` reports the record as absent without failing the whole deployment check

### Requirement: Credential inheritance respects its boundaries

Inheritance SHALL copy references only, never overwrite a resolved reference or copy sign-in records, and never log secret values. It SHALL validate the host `Context` and `Provider` constructors plus `describe`/`resolve` before reading the source store. Disabled switches, absent or over-readable sources, unusable providers, missing seams, or refused writes SHALL leave boot running untouched.

#### Scenario: An already resolved reference

- **WHEN** a reference already resolves from the managed store, the launch environment, or either `.env`
- **THEN** it is not overwritten, so an explicit `DEEPSEEK_API_KEY=… dsh` prevents copying into an empty store

#### Scenario: Sign-in records

- **WHEN** the source store also holds `records` (account grants, OAuth tokens)
- **THEN** no record is copied into the current home

#### Scenario: Boundaries that must not block a boot

- **WHEN** inheritance is switched off, the source document is absent or over-readable, the host provides no credential seam or exposes non-constructible `Context`/`Provider` classes, or the seam refuses the write
- **THEN** the boot continues, the store is unchanged, and the condition is named once in the host log without any secret value

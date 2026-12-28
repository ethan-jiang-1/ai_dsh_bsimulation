# Delta for run/evidence

## MODIFIED Requirements

### Requirement: Trajectory diagnosis analyzes a run's session tree read-only

Multi-role trajectory diagnosis (`diagnoseRun` / `diagnoseExportZip`) SHALL inspect a run's session tree read-only from its isolated bucket or export ZIP, reporting per-role ledgers, behavioral smells, projection drift, and redacted host logs. Shell output and fd-duplication redirects SHALL NOT trigger `outside-case-read`, while input redirects and genuine out-of-case reads SHALL remain flagged.

#### Scenario: Read-only bucket and ZIP diagnosis isolates workspace and correlates host logs

- **WHEN** `diagnoseRun` or `diagnoseExportZip` runs against a multi-role case bucket or export ZIP
- **THEN** it isolates the workspace bucket, produces per-role ledgers, smells, drift findings, and correlated host logs with zero filesystem writes

#### Scenario: Host-home searches are flagged, pack-internal reads are clean, and predicates are shared

- **WHEN** the diagnosis inspects a recorded Lead turn, and the runtime observer inspects the same command shapes live
- **THEN** a shell search rooted in the host home tree outside the known roots (workspace, run, attachment/DSH home, the pack itself) is reported as `host-home-fishing`, a read of the pack's own shipped files under `node_modules/dsh-bizsim-pack` (outside its `src/`) is not source-tree fishing, and both surfaces answer through one shared predicate set

#### Scenario: Out-of-case reads and zh tool-description drift are flagged without false positives or double-reporting

- **WHEN** diagnosis inspects known-bad v4 fixtures for `outside-case-read` (`T-035`) and `tool-desc-language-drift` (`T-036`) alongside valid `bsim` CLI calls, allowlisted workspace/inbox/attachment/pack reads, shell output/fd-duplication redirects (`2>/dev/null`, `2>&1`, `&>/dev/null`), fishing smells, and English-locale runs, and `probe:eval -- --self-check` validates the 3 high-risk slices
- **THEN** both smells fire on their known-bad fixtures, `outside-case-read` exempts `BSIM_CLI_INVOCATION_RE`, allowlisted roots, and output/fd-duplication redirects without suppressing `</etc/passwd` or `cat /etc/passwd 2>/dev/null`, and without duplicating `source-tree-fishing`/`host-home-fishing`, `tool-desc-language-drift` fires only on `zh` Lead sessions, and all 3 high-risk L3.5 slices pass `--self-check`

## ADDED Requirements

### Requirement: Standalone worker eval runs execute with live write scope and isolated context

The L3.5 DSH Web eval runner SHALL create standalone non-Lead worker sessions (`validator`, `analyst`, `critic`, `panelist`) directly on `cwd: runDir` without marking them read-only via `mode: 'view'`, SHALL disable `harness-dev-context` in the generated eval profile patch, and SHALL default live trial timeouts to `180_000` ms while preserving Lead `workspaceId` + `bind` and worker blind-read fences (`BIZSIM_VALIDATOR_BLIND_READ`).

#### Scenario: Validator eval session writes its artifact while blind reads stay denied

- **WHEN** a standalone `validator` session runs inside `runWebProfileTurn` on a materialized case
- **THEN** it is not marked as a read-only view session, can invoke `skill` and write `pev/a/iter-1/VALIDATE.md`, remains denied on `read("pev/a/iter-1/EXECUTE.md")` with `BIZSIM_VALIDATOR_BLIND_READ`, and receives no `harness-dev-context` checkout path reminder

## MODIFIED Requirements

### Requirement: Trajectory diagnosis analyzes a run's session tree read-only

Multi-role trajectory diagnosis (`diagnoseRun` / `diagnoseExportZip`) SHALL analyze a run's session tree read-only from its isolated workspace bucket or a DSH export ZIP (`session.v4.jsonl` + `subagents/<id>/session.v4.jsonl`), computing per-role ledgers, detecting behavioral smells and projection drift, and correlating redacted host logs without mutating any case or session file.

#### Scenario: Read-only bucket and ZIP diagnosis isolates workspace and correlates host logs

- **WHEN** `diagnoseRun` or `diagnoseExportZip` runs against a multi-role case bucket or export ZIP
- **THEN** it isolates the workspace bucket, produces per-role ledgers, smells, drift findings, and correlated host logs with zero filesystem writes

#### Scenario: Host-home searches are flagged, pack-internal reads are clean, and predicates are shared

- **WHEN** the diagnosis inspects a recorded Lead turn, and the runtime observer inspects the same command shapes live
- **THEN** a shell search rooted in the host home tree outside the known roots (workspace, run, attachment/DSH home, the pack itself) is reported as `host-home-fishing`, a read of the pack's own shipped files under `node_modules/dsh-bizsim-pack` (outside its `src/`) is not source-tree fishing, and both surfaces answer through one shared predicate set

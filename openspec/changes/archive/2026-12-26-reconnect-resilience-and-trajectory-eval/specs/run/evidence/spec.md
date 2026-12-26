## MODIFIED Requirements

### Requirement: Trajectory diagnosis analyzes a run's session tree read-only

Multi-role trajectory diagnosis (`diagnoseRun` / `diagnoseExportZip`) SHALL analyze a run's session tree read-only from its isolated workspace bucket or a DSH export ZIP (`session.v4.jsonl` + `subagents/<id>/session.v4.jsonl`), computing per-role ledgers, detecting behavioral smells (including allowlisted/deduped `outside-case-read` and `zh`-only Lead `tool-desc-language-drift`) and projection drift, and correlating redacted host logs without mutating any case or session file.

#### Scenario: Read-only bucket and ZIP diagnosis isolates workspace and correlates host logs

- **WHEN** `diagnoseRun` or `diagnoseExportZip` runs against a multi-role case bucket or export ZIP
- **THEN** it isolates the workspace bucket, produces per-role ledgers, smells, drift findings, and correlated host logs with zero filesystem writes

#### Scenario: Host-home searches are flagged, pack-internal reads are clean, and predicates are shared

- **WHEN** the diagnosis inspects a recorded Lead turn, and the runtime observer inspects the same command shapes live
- **THEN** a shell search rooted in the host home tree outside the known roots (workspace, run, attachment/DSH home, the pack itself) is reported as `host-home-fishing`, a read of the pack's own shipped files under `node_modules/dsh-bizsim-pack` (outside its `src/`) is not source-tree fishing, and both surfaces answer through one shared predicate set

#### Scenario: Out-of-case reads and zh tool-description drift are flagged without false positives or double-reporting

- **WHEN** diagnosis inspects known-bad v4 fixtures for `outside-case-read` (`T-035`) and `tool-desc-language-drift` (`T-036`) alongside valid `bsim` CLI calls, allowlisted workspace/inbox/attachment/pack reads, fishing smells, and English-locale runs, and `probe:eval -- --self-check` validates the 3 high-risk slices
- **THEN** both smells fire on their known-bad fixtures, `outside-case-read` exempts `BSIM_CLI_INVOCATION_RE` and allowlisted roots without duplicating `source-tree-fishing`/`host-home-fishing`, `tool-desc-language-drift` fires only on `zh` Lead sessions, and all 3 high-risk L3.5 slices pass `--self-check`

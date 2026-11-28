## ADDED Requirements

### Requirement: Multi-role trajectory diagnosis analyzes a run's session tree read-only from its bucket or a DSH export ZIP

`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` SHALL resolve a run's Lead and child sessions strictly within the Lead's workspace bucket (never scanning unrelated `$DSH_HOME/sessions/` buckets) or from a DSH `/export` ZIP archive, reporting a per-role ledger, BizSim diagnostic smells, raw-log vs frozen-summary vs Cockpit projection consistency, and time-windowed host logs read-only.

#### Scenario: Run diagnosis isolates its workspace bucket, detects smells and projection drift, and correlates host logs

- **WHEN** `diagnoseRun(runDir)` runs with an isolated `$DSH_HOME` containing the Lead + child sessions, an unrelated unreadable bucket, `logs/checks.md`, `logs/session-summary.json`, and `logs/bizsim-host.jsonl`
- **THEN** it never reads the unrelated bucket, reports per-role totals, flags protected writes, `bash sleep`, `node_modules/` fishing, tool-contract mismatch, gate thrashing, and frozen-summary/projection mismatches, and slices host logs by time window

#### Scenario: Export ZIP diagnosis reads DSH /export archives without DSH_HOME

- **WHEN** `diagnoseExportZip(zipPath)` reads a ZIP containing `session.v4.jsonl` and `subagents/<id>/session.v4.jsonl`
- **THEN** it reconstructs the Lead and child tree, computes per-role totals and smells, and returns a clean report with `hostEvents: []` when no host log is supplied

# Proposal: trajectory-diagnostic-probe-and-playbook

## Why

Change 1 (`runtime-native-trace-and-logging`, archived) wired DSH-native `ctx.logger` traces, the redacted rotating `ctx.logger.exporter()` (`$DSH_HOME/logs/bizsim-host.jsonl`), and read-only `tools/result` observations. However, post-mortem forensics over a multi-agent BizSim run still lack a reusable cross-tree diagnostic probe and a clear troubleshooting playbook: existing `bsim trace` and `probes/session/session-trace-probe.mjs` inspect only one session superficially, `findWorkspaceSessions` walks every bucket under `$DSH_HOME/sessions/`, and developers have no single scenario-based guide explaining how to combine DSH native tools (`ui-trajectory`, `/export`, `inspector-profile`, `startup-*.log`) with BizSim's domain probe.

## 可观察断言

- 入口: `node probes/analyze/trajectory.mjs --run <runDir> [--json]` (or `--zip <dsh-session-*.zip>` exported by DSH `/export`), plus `docs/engineering/dev-environment.md` and `probes/analyze/README.md`
- 看到: The read-only probe resolves the Lead + child subagent tree strictly inside the target workspace bucket (or directly from a DSH `/export` ZIP), outputs a per-role/total ledger, BizSim-specific diagnostic smells, raw-log vs frozen-summary vs Cockpit projection consistency checks, and time-windowed `logs/checks.md` + `bizsim-host.jsonl` correlation.
- 反例: Removing targeted bucket lookup or projection consistency checks from `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` makes `tests/lib/evidence/trajectory-diagnose.spec.mjs` fail red.

## What Changes

- Add `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` owning pure read-only multi-role trajectory diagnosis (`diagnoseRun`, `diagnoseExportZip`, `formatDiagnosisReport`): targeted single-bucket Lead + child discovery (never scanning unrelated `$DSH_HOME/sessions/` buckets), pure-Node ZIP parsing for DSH `/export` archives (`session.vN.jsonl` + `subagents/<id>/session.vN.jsonl`), per-role/total ledger (turns, steps, LLM/tool wall time, tool errors, retries, usage), BizSim diagnostic smell detection (protected artifact writes, `bash sleep` polling, source-tree fishing, `/tmp/` writes, subagent tool-contract mismatch, `FS_NOT_OBSERVED` rewrite waste, `logs/checks.md` gate thrashing), raw-log vs `logs/session-summary.json` vs Cockpit `buildProcessDetail`/`buildStudioDetail` consistency checks, and time-windowed `bizsim-host.jsonl` correlation (gracefully empty when absent).
- Add the read-only `show` CLI probe `probes/analyze/trajectory.mjs` (plus `probe:trajectory` script in `package.json`) supporting `--run <runDir>`, `--zip <export.zip>`, `--json`, and `--strict`.
- Document the scenario-based "DSH native tools + BizSim probe" troubleshooting playbook in `docs/engineering/dev-environment.md`, `probes/README.md`, and `probes/analyze/README.md`, and register `trajectory-diagnose.mjs` in `packages/bizsim-pack/src/README.md`.
- 明确不做：Does not edit `vendor/dsh/` (CHARTER §1), does not add new npm dependencies (uses Node built-in `node:zlib`), does not write product state or promote `probes/analyze/trajectory.mjs` into a blocking repository gate, and does not build a custom frontend trajectory UI (DSH `ui-trajectory` and `inspector-profile` own live visual inspection).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: Multi-role trajectory diagnosis resolves a run's Lead and child sessions strictly within its workspace bucket or a DSH `/export` ZIP, detects BizSim workflow smells, checks raw-log vs frozen-summary vs Cockpit projection consistency, and correlates time-windowed host logs read-only.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `probes/analyze/trajectory.mjs`, `package.json`, `packages/bizsim-pack/src/README.md`, `probes/README.md`, `probes/analyze/README.md`, `docs/engineering/dev-environment.md`, `docs/reference/run-protocol-map.md`, `docs/reference/spec-trace.md`
- Compatibility: Additive and read-only. Historical runs without `bizsim-host.jsonl` or without usage fields degrade gracefully with empty host-event lists and null/zero usage totals.
- Acceptance: `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `pnpm verify`, `pnpm test`, and real-run sighting against `runtime/harness-home` / synthetic `/export` ZIP.

## Decomposition

- source_issue: `2026-11-28-runtime-logging-and-diagnostic-probes`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 (`runtime-native-trace-and-logging`, archived) established DSH-native host trace retention under `host-boundary`; Change 2 delivers the read-only multi-role trajectory diagnostic probe (`--run` + `/export` `--zip`) and scenario-based troubleshooting playbook under `run-protocol` + `probes/analyze/` + `docs/engineering/`.
- not_split_because: The pure multi-role analyzer, its thin `probes/analyze/trajectory.mjs` CLI wrapper, and the operational playbook form one cohesive "how to diagnose a run" delivery closing the parent issue.
- landing_order: runtime-native-trace-and-logging -> trajectory-diagnostic-probe-and-playbook

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` + `probes/analyze/trajectory.mjs` + `docs/engineering/dev-environment.md`
- seam: protocol
- bounded question: How can a developer or agent diagnose a multi-agent BizSim run in seconds from either a local run bundle or a DSH `/export` ZIP while reusing DSH's native observability stack?
- adjacent contracts: `run-protocol` (read-only over `state.json`, `logs/checks.md`, `logs/session-summary.json`, and DSH session logs), `cockpit` (read-only cross-check against `buildProcessDetail`/`buildStudioDetail`), `surfaces` (`probes/analyze/` stays `show` surface)
- evidence seam: `tests/lib/evidence/trajectory-diagnose.spec.mjs`
- not in scope: Modifying `vendor/dsh/`, writing `state.json`, replacing DSH `ui-trajectory` / `inspector-profile`, or gating CI on `probes/analyze/trajectory.mjs`
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- discovery entry: `probes/analyze/trajectory.mjs` / `pnpm probe:trajectory` / `docs/engineering/dev-environment.md`
- earliest capture layer: `tests/lib/evidence/trajectory-diagnose.spec.mjs`

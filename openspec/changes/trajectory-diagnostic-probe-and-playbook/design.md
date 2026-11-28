# Design

## Context

DSH's native session export (`vendor/dsh/packages/session-query/session-log-export/src/archive.ts`) streams a standard DEFLATE/STORE ZIP archive with root log `session[.vN].jsonl` and descendant logs `subagents/<id>/session[.vN].jsonl`. Locally, DSH stores sessions under `$DSH_HOME/sessions/<workspace-bucket>/<session-id>/session.vN.jsonl[.zstd]`. Change 1 (`2026-11-28-runtime-native-trace-and-logging`) added `$DSH_HOME/logs/bizsim-host.jsonl` (+ `.1.jsonl`) capturing structured `bizsim:*` decisions and host `warn`/`error` records.

## Goals / Non-Goals

- **Goals**:
  - Provide one pure read-only diagnostic engine (`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`) shared by tests and `probes/analyze/trajectory.mjs`.
  - Support both `--run <runDir>` (targeted single-bucket child discovery — never scanning unrelated workspace buckets under `$DSH_HOME/sessions/`) and `--zip <export.zip>` (pure-Node ZIP reader over DSH `/export` archives with zero external dependencies).
  - Detect high-signal BizSim smells and raw-log ↔ frozen-summary ↔ Cockpit projection drift automatically.
  - Document the end-to-end "DSH native tools first, BizSim probe second" troubleshooting playbook in `docs/engineering/dev-environment.md` and `probes/README.md`.
- **Non-Goals**:
  - Zero new npm dependencies (`node:zlib` `inflateRawSync` parses standard ZIP entries directly).
  - Never mutate `state.json`, session logs, or run artifacts.
  - Never turn `probes/analyze/trajectory.mjs` into a blocking `checks/` gate.

## Decisions

1. **Targeted single-bucket lookup**: For `--run <runDir>`, locate the Lead session directory via `findSessionDir(state.session_id, sessionsRoot)` and inspect **only** sibling session directories inside that same `<workspace-bucket>` (matching `parentSession === leadId` or listed in Lead `subagent/catalog`), avoiding O(all sessions) scans across unrelated workspaces.
2. **Pure-Node ZIP reader for DSH `/export` archives**: Parse End-of-Central-Directory (EOCD) and Central Directory entries using `Buffer` + `zlib.inflateRawSync` (supporting STORE method 0 and DEFLATE method 8, rejecting path traversal and bounding entry size), matching `vendor/dsh/packages/session-query/session-log-export/src/archive.ts` layout (`session[.vN].jsonl` and `subagents/<id>/session[.vN].jsonl`).
3. **Artifact-grammar compliance**: Parse `<runDir>/logs/checks.md` through `parseDocument` + `tableRows` from `document.mjs` (never `.split('|')`), honoring CHARTER §12.
4. **Read-only Cockpit projection consistency check**: Call `buildProcessDetail(runDir, state)` and `buildStudioDetail(runDir, state)` in read-only mode to compare projected `subagents`, `closed` phase stage, frozen `logs/session-summary.json` turns, and `studio.basis.items[].label` against raw session facts.
5. **Graceful time-window host-log slicing**: Read `<home>/logs/bizsim-host.1.jsonl` and `bizsim-host.jsonl` when present, slicing entries within `[firstEventAt - 60s, lastEventAt + 60s]` and filtering to matching `sessionId`/`run` or host `warn`/`error`; return `[]` when absent.

## Alternatives

- **Adding an npm ZIP library (`fflate`/`adm-zip`)**: Rejected to keep `dsh-bizsim-pack` zero-runtime-dependency and avoid lockfile churn; reading standard Central Directory ZIP entries with `node:zlib` is ~65 lines of deterministic Node code.
- **Reusing `findWorkspaceSessions` across all `$DSH_HOME/sessions/` buckets**: Rejected because scanning thousands of sessions across unrelated workspaces is slow and brittle; single-bucket lookup scopes I/O to the Lead's own workspace bucket.
- **Putting the probe inside `bsim` CLI**: Rejected for this round so `probes/analyze/` keeps its `show` surface boundary and `bsim` stays focused on product state/gates; the pure library in `src/lib/trajectory-diagnose.mjs` keeps a future CLI facade trivial if needed.

## Risks / Trade-offs

- **ZIP64 archives**: DSH `/export` writes standard 32-bit ZIP headers via `fflate`; non-ZIP or unsupported compression methods fail cleanly with an explicit error instead of crashing.
- **Historical runs without `usage` or `bizsim-host.jsonl`**: Handled gracefully by reporting zero/null usage totals and `hostEvents: []` rather than failing diagnosis.

## Migration Plan

Purely additive read-only library, `probes/analyze/trajectory.mjs` script, and engineering documentation. Zero breaking changes or migration steps.

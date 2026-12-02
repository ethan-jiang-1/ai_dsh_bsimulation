# Design: session-bounded-read-and-hotpath

## Context

Even after `BUG-335` introduced bounded head reads in `session-log.mjs`, four consumers (`findWorkspaceSessions`, `loadBucketTree`, `checkPev`, `installSessionLink`/`attachSession`) still performed full zstd decompressions or per-lane/per-event repeated scans on unrelated, other-run, or unchanged corrupt logs.

## Goals / Non-Goals

- **Goals:**
  - Filter other-run sessions in `findWorkspaceSessions` and validate normal binds in `attachSession` from bounded head metadata (`readSessionHeader(..., { includeWorkingDirectory: true })`).
  - Filter unrelated bucket siblings in `loadBucketTree` via direct catalog lookup (when present) and `readSessionHeader` (when no catalog).
  - Memoize child discovery and Lead `VALIDATE.md` tampering scans once per `checkPev` call with `try/catch` fault isolation so corrupt Lead logs never hide failing candidate lanes.
  - Skip bare-UUID subagents and non-trigger events in `installSessionLink`, stat-gate unchanged failing logs, and deduplicate `warnPending` while preserving automatic recovery when the log changes.
- **Non-Goals:**
  - Changing the pinned export surface of `session-log.mjs`.
  - Removing legacy no-catalog bucket scanning (`BUG-345`, held for user approval).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-346` | Same-workspace sessions bound to other runs | `findWorkspaceSessions` fully decompresses before discarding | `tests/lib/evidence/session-log-cost.spec.mjs :: findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression` |
| `BUG-347` | Unrelated sibling logs in the Lead's bucket | `diagnoseRun` (`loadBucketTree`) calls `readEvents` on every sibling | `tests/lib/evidence/session-log-cost.spec.mjs :: diagnoseRun skips unrelated bucket sessions via catalog and head-only header filtering without full decompression` |
| `BUG-394` | Corrupt Lead zstd log or 4-lane `checkPev` | `checkPev` crashes hiding `C1` fail verdict; repeats Lead/child scans per lane | `tests/lib/evidence/session-log-cost.spec.mjs :: checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run` |
| `BUG-395` | 50+ `session/event` callbacks on subagent UUIDs / corrupt logs, or giant Lead zstd | Warning flood, repeated full decompressions on hot path | `tests/lib/host/host-session-link.spec.mjs :: installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first` |

1. **`readSessionHeader(logPath, { includeWorkingDirectory = false })`**: Reuses `forEachSessionHeadEvent` (up to 64 events / `META_HEAD_BYTES`) when `includeWorkingDirectory` is true, keeping default calls 100% unchanged and avoiding any new export on the pinned `session-log.mjs` surface.
2. **`trace.mjs`**: `attachSession` validates from head metadata first and only falls back to `summarizeSessionLog` when `workingDirectory` is absent/mismatched in the head (and `cwd` matches workspace); `findWorkspaceSessions` skips sessions whose head `workingDirectory` already points to a different run.
3. **`trajectory-diagnose.mjs::loadBucketTree`**: Uses `catalogIds` via `findSessionDir` directly when present; falls back to bucket iteration gated by `readSessionHeader(childLog)?.parentSession === leadId`.
4. **`gates/pev.mjs`**: `loadLeadPevEvidence` runs once per `checkPev` call, caching `childSessionsForRun` and all Lead `tool/call` mutations mentioning `VALIDATE.md`, catching log read errors into `cache.logError` so every lane finishes evaluation.
5. **`host/session-link.mjs`**: Filters to `LEAD_SESSION_ID` (`/^session-/`) and `LINK_TRIGGER_EVENTS`, tracks `pendingState` (`caseDir`, `logPath`, `mtimeMs`, `size`, `errorMsg`) to deduplicate warnings and skip unchanged failing logs, and clears `pendingState` on recovery.

## Alternatives

- **Exporting a brand-new `readSessionHeadMeta` function from `session-log.mjs`:** Rejected because `session-log.mjs` has a pinned public export surface (`tests/contracts/module-surface.spec.mjs`); an optional options flag on `readSessionHeader` provides the exact same single-owner primitive with zero surface expansion.

## Risks / Trade-offs

- In `attachSession`, a session that rebinds to a run after >64 events still falls back to `summarizeSessionLog`, preserving 100% correctness on late-bound sessions while making the common early-bound path strictly O(head).

# Design: session-log-resilience-and-bsim-home

## Context

`packages/bizsim-pack/src/lib/session-log.mjs` is the single adapter for DSH v3/v4 session logs, consumed by `trace.mjs`, `publish.mjs`, `cockpit/process.mjs`, `gates/trace.mjs`, and `gates/pev.mjs`. Four F3 bugs (`BUG-392`, `BUG-393`, `BUG-396`, `BUG-356`) exposed inconsistent `BSIM_HOME` handling, uncaught `EACCES`/`ENOTDIR`/`G18` errors on hostile session roots/groups, directory/file shadowing, and missing EOF/cross-frame UTF-8 handling in zstd/head readers.

## Goals / Non-Goals

- **Goals:**
  - Single-owner `configuredHome()` (`BSIM_HOME || DSH_HOME`, trimmed) across every lookup and `gates/pev.mjs`.
  - Safe filesystem probing (`isProbeFsError`) and strict `isDirectory()`/`isFile()` checks with log-bearing directory priority in `findSessionDir`/`resolveSessionLog`/`unsupportedIn`/`realChildDirs` and `findWorkspaceSessions`.
  - Correct `StringDecoder('utf8')`, cross-frame line carry, and final EOF flush across `forEachSessionEvent` (zstd), `forEachSessionHeadEvent`, and `readSessionHeader`.
- **Non-Goals:**
  - Altering the legacy no-catalog bucket fallback (`BUG-345`, held for user approval).
  - Changing bounded head filtering or `session-link` throttling (handled in C4b).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-392` | `chmod 000` or file `$DSH_HOME/sessions`, or earlier regular file `<sessionId>` | Uncaught `EACCES`/`ENOTDIR` crashes `detail=process`, `trace`, `publish`, `checkTrace` | `tests/lib/evidence/session-log.spec.mjs :: unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate` |
| `BUG-393` | `BSIM_HOME=<home>` with empty/unset `DSH_HOME` (or whitespace `DSH_HOME`) | Split-brain `traceFacts`, `attachSession` skips log check, `findWorkspaceSessions` throws, `checkPev` skips validator | `tests/lib/evidence/session-log.spec.mjs :: BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate` |
| `BUG-396` | No trailing `\n`, zstd split header / CJK UTF-8, dir `session.v4.jsonl.zstd`, empty earlier group | Dropped child events, corrupted CJK, `null` header, `EISDIR` shadow, `null` log | `tests/lib/evidence/session-log.spec.mjs :: session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow` |
| `BUG-356` | Symlink-cycle (`G18`) or `chmod 000` (`EACCES`) group under `$DSH_HOME/sessions/` | `findWorkspaceSessions` (`trace --orphans`) aborts with exit 2 and empty stdout | `tests/lib/evidence/session-log.spec.mjs :: findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions` |

1. **`configuredHome()`**: Internal helper in `session-log.mjs` reading `(process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim()`, shared by `sessionsRoot`, `describeSessionLookup`, and `configuredSessionsRoot`; mirrored in `gates/pev.mjs::checkValidatorEvidence` so whitespace `DSH_HOME` is also treated as unset.
2. **Fault-isolated lookup & anti-shadowing**: `findSessionDir` checks `statSync(dir).isDirectory()` and `insidePath(root, dir)` under `isProbeFsError`, returning immediately if `resolveSessionLog(dir) || unsupportedIn(dir).length > 0` while keeping the first empty directory as fallback. `resolveSessionLog` requires `statSync(candidate).isFile()`.
3. **Streaming UTF-8 & EOF carry**: `forEachSessionEvent` (zstd), `forEachSessionHeadEvent` (both `.jsonl` and `.zstd`), and `readSessionHeader` (zstd) use `StringDecoder('utf8')`, carry incomplete lines across frames, and flush trailing buffered lines on EOF.
4. **Group isolation in `findWorkspaceSessions`**: Per-group `insidePath`, `statSync`, and `readdirSync` are wrapped in `try/catch` skipping `GrammarError` and fs probe errors while rethrowing programming errors.

## Alternatives

- **Swallowing `EACCES`/`ENOTDIR` at the root of `findWorkspaceSessions`:** Rejected because a completely unreadable `--orphans` root should still fail clearly at the CLI boundary, while one corrupted group inside a readable root must not drop all healthy groups.

## Risks / Trade-offs

- Keeping `configuredHome` unexported preserves the pinned `session-log.mjs` module surface without any breaking export changes.

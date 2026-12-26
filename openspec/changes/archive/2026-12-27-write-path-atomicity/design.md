# Design

## Context

- Touched plane: deterministic software plane (filesystem locks, atomic temp+rename writes, manifest validation, state fingerprinting).
- Checked rejected: `R-019` (kept `bsim` as sole `state.json` writer; host observers touch only receipt JSONL under `withLock`), `R-024` (case I/O kernel stays in `case-ops.ts`, `state.ts`, `write.ts`; `setup-record.ts` and `env.ts` remain in `DSH_HOME_DEPLOY_FILES`), `R-028` (`v7..v14` compatibility unchanged; no migrations), `R-060` (untouched).
- Reuses existing `withFileLock` / `withLock` in `packages/bizsim-pack/src/lib/state.ts` — zero new lock primitives.
- Existing `scripts/bsim/commands/rerun.ts` already holds `withLock(runDir)` across `readState`, `preparePresentEvidenceInvalidation`, `prepareAskEvidenceInvalidation`, `rotateRunIterationDirs`, and `mutateStateWithAudit` (which commits `logs/present.jsonl` truncation, `logs/present.invalidated.json`, and `logs/asks.invalidated.json` in one `writeTransaction`). No edit to `rerun.ts` is required; the missing half was `appendPrivateReceipt` (`src/lib/present-receipt.ts`, shared by `appendPresentReceipt` and `appendAskReceipt`) and `recordPresentEvent` (`src/host/receipts.ts`) omitting `withLock(runDir)`.

## Goals / Non-Goals

- Goals:
  - Serialize `setup.json` writes/removals/rollbacks under `<home>/bizsim/.setup.lock` using `withFileLock` + atomic tmp/rename.
  - Validate inbox manifests via `validateIngestManifestShape()` in `assertContainedInbox()`.
  - Stage `_inbox-*` atomically (atomic file writes inside dot-prefixed staging dir, atomic dir rename into `_inbox-<id>`).
  - Commit `view-sessions` / `reset-sessions` mark files atomically, preserving prior files and cleaning `.tmp` on failure.
  - Serialize `appendPresentReceipt` / `appendAskReceipt` / `recordPresentEvent` against `bsim rerun` under `<runDir>/.bsim.lock` (re-entrant in-process, deadlock-free single lock).
  - Remove `mtimeMs` from `retry-breaker.ts` `fingerprintStateFile()` in favor of SHA-256 content hash.
- Non-Goals:
  - Reworking `_run-settings.json` locking (`cockpit-contract-truth`).
  - Introducing a second lock primitive or async retry queue.
  - Removing empty `bizsim/` directory inside/after `removeSetup` (avoiding a concurrent `rmdirSync` vs lock-acquire race; callers and tests only require `setup.json` absence).
  - Touching `openspec/changes/state-truthful-types/`, `vendor/dsh/`, or `<v7` branches.

## Decisions

1. **Shared `setup.json` lock & atomic writer (`src/lib/setup-record.ts`)**: `setupLockPath(home)` places `.setup.lock` directly beside `setup.json`; `withSetupLock` validates the directory is not a symlink, ensures `0o700`, delegates to `withFileLock`, and re-checks the directory inside the lock. `writeSetupFileAtomic` rejects symlinked directories or symlinked/non-regular `setup.json`, stages `.setup.<pid>.<hex>.tmp` with `0o600`, renames atomically, enforces `0o600`, and removes the temp file in `finally` only when `!committed`. Both `scripts/bsim/env.ts` (`writeSetup`, `removeSetup`) and `scripts/bsim/commands/uninstall.ts` (rollback) delegate to it. `removeSetup` exits early without creating `bizsim/` if the directory or file does not exist.
2. **Shared atomic kernel file writer (`src/lib/case-ops.ts`)**: `writeKernelFileAtomic(file, data, mode)` ensures the parent directory, rejects symlinked target leaves (`GrammarError(RULE.SYMLINK, ...)`), writes a sibling `.<base>.<pid>.<hex>.tmp`, sets `mode`, renames atomically, and cleans up the temp file on failure (`if (!committed)`).
3. **Inbox staging + manifest validation (`src/lib/ingest.ts`)**: All 7 file writes (`raw/*`, `extracted/*`, `BP.md`, `manifest.json`) use `writeKernelFileAtomic` inside `runs/.<inboxId>.staging`, followed by `renameKernelPath(stagingDir, inboxDir)`. On any error, `catch` deletes `stagingDir` and removes `runs/` if it did not previously exist. `assertContainedInbox()` invokes `validateIngestManifestShape(parsedManifest.value)` and throws `invalid_inbox` if any error is returned.
4. **Session marks (`src/host/workspace.ts`)**: `markHostViewSession` and `markHostResetSession` call `writeKernelFileAtomic(file, ..., 0o600)`, keeping the existing best-effort memory-fallback contract on write/rename failure while guaranteeing prior on-disk mark files stay byte-identical.
5. **Single case lock across rerun and receipts (`src/lib/present-receipt.ts`, `src/host/receipts.ts`)**: `appendPrivateReceipt` wraps `appendContained` + `chmodSync` in `withLock(runDir, ...)`. Because `ask-receipt.ts` delegates `appendAskReceipt` to `appendPrivateReceipt`, both receipt logs share the exact `<canonical(runDir)>/.bsim.lock` lock used by `rerun.ts`. `recordPresentEvent` also wraps `readState` + `makePresentReceipt` + `appendPresentReceipt` in `withLock(caseDir, ...)` (re-entrant with `appendPrivateReceipt` via `heldLocks` in `state.ts`). Only one lock is ever held on this path, so deadlock is structurally impossible.
6. **Content-hash breaker fingerprint (`src/host/retry-breaker.ts`)**: `fingerprintStateFile` reads `state.json` bytes once via `readKernelBytes`, computes `sha256(...).slice(0, 16)`, parses once with `parseJsonObject`, and returns `${contentHash}:${st.size}:${phase}:${status}:${iter}:${rev}` (or `${contentHash}:${st.size}:unreadable` for corrupt JSON, `${st.ino}:${st.size}:unreadable` for non-ENOENT read errors, `'missing'` for ENOENT/ENOTDIR/non-regular/symlink). `st.mtimeMs` is completely removed.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `withSetupLock` + `writeSetupFileAtomic` | `removeSetup` returns `removed: []` without creating `bizsim/`; `writeSetup` validates record first before creating dir | non-object/empty-profile throws before locking; corrupt registry throws inside lock without overwriting | schema-1 registry upgrades cleanly to schema-2 inside lock | writes schema-2 entry preserving sibling profiles | N/A (home-scoped profile registry) | failed rename cleans `.tmp`, leaves prior `setup.json` intact, lock released in `finally` |
| `assertContainedInbox` + `ingestToInbox` | missing path/file throws `inbox_not_found`/`invalid_inbox` | `validateIngestManifestShape()` errors throw `invalid_inbox` | legacy minimal manifest without optional fields passes | schema-1 manifest with `files`/`signals`/`notices` passes | N/A (workspace-scoped inbox) | rename fault removes staging dir (and fresh empty `runs/`), retry succeeds cleanly |
| `writeKernelFileAtomic` (session marks) | absent mark dir created `0o700` | N/A (host-generated JSON) | overwrites prior mark atomically | writes `0o600` JSON atomically | session ID validated by `VIEW_SESSION_ID_RE`; prior mark intact on failure | temp file removed on failure; retry replaces atomically |
| `appendPrivateReceipt` (`withLock(runDir)`) | creates `logs/*.jsonl` `0o600` under lock | `rerun` marker non-regular fails transaction before commit | pre-rerun `ask`/`present` receipts retired by `rerun` inside same lock | post-rerun receipt waits for `rerun` commit then appends cleanly | same-process nested `withLock` is re-entrant (no deadlock); cross-process waits up to `BSIM_LOCK_WAIT_MS` | lock released in `finally`; timeout fails closed cleanly |
| `retry-breaker` `fingerprintStateFile` | `runDir === null` returns `null`; absent `state.json` returns `'missing'` | corrupt JSON hashes raw bytes + `unreadable` | `mtimeMs`-only touch keeps exact same hash (breaker stays tripped) | same-`mtimeMs` same-size content edit changes hash (breaker resets) | per-session streaks compare canonical `runDir` + content hash | read failure never leaks `mtimeMs`; next valid read recomputes hash |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `withSetupLock` + `writeSetupFileAtomic` | refuses symlinked `bizsim/` dir and symlinked `setup.json` leaf before writing | `lstat`/read error surfaces; lock released in `finally` |
| `assertContainedInbox` + `writeKernelFileAtomic` | refuses symlinked inbox dir, internal symlinks, and symlinked leaf targets | unreadable `BP.md`/`manifest.json` throws; failed write removes `.tmp` |
| `appendPrivateReceipt` + `rerun` | `appendContained` (`O_NOFOLLOW`) and `assertContainedPath(..., { rejectSymlinks: true })` refuse symlinked receipts/markers | lock wait timeout fails closed; unreadable `state.json` fails inside lock and releases lock |
| `fingerprintStateFile` | `lstatOrNull` treats symlinked `state.json` as `'missing'` | `ENOENT`/`ENOTDIR` returns `'missing'`; other read errors return `${st.ino}:${st.size}:unreadable` |

## Alternatives

- Separate lock helper for `setup.json`: rejected — duplicates `withFileLock` and stale-reclaim logic already maintained in `src/lib/state.ts`.
- Using `writeTransaction` for `raw/*` binary inbox copies: rejected — `writeTransaction` only accepts UTF-8 text via `writerText()`, whereas `raw/` stores raw binary `.docx`/`.pdf`/`.pptx`/`.xls` buffers. `writeKernelFileAtomic` + staging directory rename handles both binary and text files portably.
- Removing empty `bizsim/` dir in `removeSetup` after releasing `.setup.lock`: rejected — creates a tiny race against a concurrent writer creating `.setup.lock.tmp-*`.
- Promote to openspec/rejected/: no (local implementation fixes reusing existing repository lock/atomic-write contracts; no new forbidden route)

## Risks / Trade-offs

- Cross-process lock wait defaults to `BSIM_LOCK_WAIT_MS` (2000ms). Receipt appends under heavy `rerun` contention fail closed with a clear lock-busy message rather than racing or silently dropping receipts; `recordPresentEvent` / `recordAskToolResult` already catch errors and warn via `onSkip`.
- Reading `state.json` bytes once per guard/observer check inside `retry-breaker.ts` adds a tiny synchronous read on a small JSON file in exchange for eliminating `mtimeMs` nondeterminism.

## Migration Plan

none

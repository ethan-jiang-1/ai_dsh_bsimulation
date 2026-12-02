# Design: lock-primitive-atomic-claim

## Context

`packages/bizsim-pack/src/lib/state.mjs::withLock` is the single mutual-exclusion primitive guarding all `bsim` mutations and case moves. Previously it created `.bsim.lock` via `fs.writeFileSync(lock, token, { flag: 'wx' })` and `.bsim.lock.reclaim` via `fs.openSync(claim, 'wx')` + `fs.writeSync(handle, String(process.pid))`. Both expose an observable 0-byte file on disk before the token bytes land. Because `isStaleToken("")` returned `true` immediately, a peer process could unlink a live peer's brand-new claim or lock and trigger split-brain mutual exclusion failure.

Touched plane: deterministic software plane (case writer lock primitive). No vendor edit.

## Goals / Non-Goals

- **Goals**:
  - Zero 0-byte window on `.bsim.lock` and `.bsim.lock.reclaim` publication.
  - Defense-in-depth grace window (`2000ms`) so any fresh 0-byte file (e.g., from an older process) is never judged stale, while aged 0-byte orphans still self-heal.
  - Unique `pid:nonce` reclaim claim token verified before moving the lock and before unlinking `claim` in `finally`.
- **Non-Goals**:
  - Changing the external `withLock` / `mutateState` / `lockWaitMs` API or `module-surface.spec.mjs`.
  - Adding lock calls to `restore`/`purge`/`research` (separate downstream changes).

## Decisions

1. **Atomic hard-link publication (`publishExclusiveToken`).** Write `token` to a private staging file `${target}.tmp-${process.pid}-${nonce}`, then call `fs.linkSync(staged, target)` (atomic on POSIX, fails with `EEXIST` if already present, avoids raw `renameSync` restricted by `document-only` gate in `src/lib`), and remove `staged` in `finally`.
2. **Grace-windowed empty-token staleness (`isStaleLockFile`).** Treat `token === ''` as stale only when `Date.now() - stat.mtimeMs >= 2000`; any `statSync` error returns `false` (fail-closed).
3. **Unified verified removal (`removeVerifiedStaleFile`) + owner-checked claim cleanup.** Both `clearStaleClaim` and `reclaimStaleLock` move the stale file aside via `linkSync` + `rmSync` and restore it if its moved token differs from `expectedToken`. `reclaimStaleLock` stamps `claim` with `pid:nonce`, re-verifies `readLockToken(claim) === claimToken` before touching `lock`, and only removes `claim` in `finally` if it still owns `claimToken`.

## Alternatives

- **Keep `openSync('wx')` and rely solely on the 2000ms grace window**: still leaves a 0-byte window under OS stalls >2s and fails to prevent unconditional `finally` unlink of a peer's claim; combining atomic `linkSync` publication with the grace window closes both.

## Risks / Trade-offs

- Stale temporary staging files if a process is `SIGKILL`ed between `writeFileSync(staged)` and `finally`: private `.bsim.lock*.tmp-*` names never interfere with `.bsim.lock` or `.bsim.lock.reclaim` acquisition, and C1d (`BUG-390`/`366`) will exclude all `.bsim.lock*` transient files from case copies/exports.

## Migration Plan

none: lock files are transient; existing `.bsim.lock` and `.bsim.lock.reclaim` formats remain compatible.

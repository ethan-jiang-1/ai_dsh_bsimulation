# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` `R-049` (single cohesive change), `R-051` (`tools/dev/worktree.ts` is operate/act), `R-053` (no stale cache reuse or baseline relaxation), `R-055` (all temp worktrees stay inside registered `runtime/tmp/`), and `R-001` (`vendor/dsh` remains strictly read-only). None blocks this change.
- Touches repository harness/tooling plane only (`checks/`, `tools/`, `tests/checks/`).

## Goals / Non-Goals

- Goal: Remove the zombie `runtime/mutants.lock` abort from read-only `verify`/`test` and scope the lock to `--record-baseline` writes.
- Goal: Deliver `pnpm wt create|list|clean` creating clean isolated worktrees under `runtime/tmp/wt-<name>` in `<= 15s` (measured ~10.5s APFS floor vs 56.6s `cp -al`) with coherent `vendor/dsh` paths.
- Goal: Stage test JUnit and `child-v8` artifacts per PID with atomic rename and `finally` cleanup.
- Goal: Support `openspec:archive --isolated` and `resolveChangeModifiedFiles` committed-only scoping (`{ includeUntracked: false }` / `BSIM_CHANGE_SCOPE=committed`).
- Non-Goal: Change `verify:closeout` lane routing or receipts (Wave 2), add `pnpm closeout` (Wave 3), or touch product code / `vendor/dsh`.

## Decisions

### Narrow `runtime/mutants.lock` to baseline recording

`checks/mutants/run.ts` has run every mutation in detached worker worktrees under `runtime/tmp/mutants-pool-*` since `7d29717b`. Locking read-only `verify` and `test` protects a behavior that no longer exists. Keeping the lock exclusively for `--record-baseline` prevents concurrent baseline races while letting `verify`/`test` and non-recording mutant runs proceed freely; `runtime/reports/mutants.json` and `checks/mutants/baseline.json` write via temp file + `renameSync`.

### Coherent worktree layout (`tools/dev/worktree.ts`, `<= 15s`)

Each `pnpm wt create <name>` creates `runtime/tmp/wt-<name>` via `git worktree add --detach`, attaches a real detached submodule worktree for `vendor/dsh` at the pinned commit in `vendor/MANIFEST.json`, CoW-clones ignored `lib`/`dist`/`native/system/packages/*/bin` directories (`COPYFILE_FICLONE`) inside `vendor/dsh` (so `.gitignore`'s trailing-slash rules ignore them cleanly and TypeScript sees one canonical `vendor/dsh` path across both `@deepseek-ai/*` and direct relative imports), mirrors `node_modules` with relative `@deepseek-ai/*` and `dsh-bizsim-pack` links, and copies `packages/bizsim-pack/lib`. `clean` removes both worktrees and prunes git metadata.

### Per-PID report staging

`checks/test/run.ts` passes a per-PID temp JUnit path to Vitest and renames normalized XML onto the final `junit*.xml` path; `child-v8-${pid}` isolates V8 dumps across concurrent runs and is removed in `finally`.

### Isolated archive and committed-only diff scope

`archive-change.ts --isolated` verifies `assertDocMapsGreen` and `closeout` read-only checks inside a freshly created `pnpm wt` worktree before renaming the change in the caller tree (cleaning the temp worktree in `finally`), preventing foreign untracked files from blocking archive. `resolveChangeModifiedFiles` adds `{ includeUntracked?: boolean }` (defaulting to `process.env.BSIM_CHANGE_SCOPE !== 'committed'`), keeping existing behavior by default while giving isolated/committed runs an explicit escape hatch.

## Alternatives

- `cp -al node_modules` (56.6s): rejected — slow and produced dual-realpath `TS2345` errors against `vendor/dsh`.
- Symlinking `vendor/dsh` directly: rejected — git fails with `expected submodule path 'vendor/dsh' not to be a symbolic link`.
- Symlinking `lib/` / `node_modules/` dirs directly inside `vendor/dsh` worktree: rejected — `.gitignore` trailing-slash rules (`lib/`, `node_modules/`) do not ignore symlinks, leaving `vendor/dsh` dirty.
- Promote to openspec/rejected/: no (local harness isolation and lock-scope fix; durable governance route promoted in Wave 4)

## Risks / Trade-offs

- Windows uses directory junctions for symlinked directories; `worktree.ts` uses `'junction'` on `win32` and `'dir'` elsewhere.
- If a process is `SIGKILL`ed mid-`wt create`, `pnpm wt clean --stale` removes orphaned worktrees and prunes both superproject and submodule worktree metadata.

## Migration Plan

- none: all existing CLI flags and exported helper signatures remain backward-compatible.

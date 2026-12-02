# Design: case-copy-lock-filter-and-export-excl

## Context

Case transfer helpers live in `packages/bizsim-pack/src/lib/case-ops.mjs` and are consumed by `case-adopt.mjs`, `case-export.mjs`, and `scripts/bsim/commands/pack.mjs`. `state.mjs` creates transient lock files under the `.bsim.lock` family (`.bsim.lock`, `.bsim.lock.reclaim`, `.bsim.lock.stale-*`, `.bsim.lock.*.tmp`).

## Goals / Non-Goals

- **Goals:**
  - Define one single-owner matcher `isTransientLockName(name)` in `case-ops.mjs` and use it in both counting (`countRegularTree`) and copying/collecting (`copyCaseFiltered`, `collectCaseFiles`) for `adopt` and `export`.
  - Guarantee atomic exclusive target publication for `!force && !allowOverwrite` external outputs in `withExternalCaseOutput` using `fs.linkSync(tmp, target)`.
- **Non-Goals:**
  - Modifying `migrate-case` (handled in Cluster C8 `BUG-366`, which will reuse `isTransientLockName`).
  - Changing `--force` or `allowOverwrite: true` overwrite semantics.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-390` | `adopt`/`export` on a case with `.bsim.lock` and `.bsim.lock.reclaim`/`.stale-*` | `adopt` fails copy verification; lock residue leaks into destination & tar | `tests/lib/case/adopt.spec.mjs :: adopt and export exclude transient lock and reclaim files without failing copy verification` |
| `BUG-391` | Concurrent `bsim export --out <same>` without `--force` | All processes exit 0 and overwrite via `renameSync` | `tests/cli/export.e2e.mjs :: concurrent export without --force succeeds once and refuses overwrites atomically` |

1. **Transient lock filter (`BUG-390`)**:
   - Export `isTransientLockName(name)` (`name === '.bsim.lock' || name.startsWith('.bsim.lock.')`) from `case-ops.mjs`.
   - Extend `countRegularTree(dir, { excluded = new Set(), excludeMatch = null } = {})` and `copyCaseFiltered(source, staging, { excluded = new Set(), excludeMatch = null, cp = fs.cpSync } = {})` to apply the exact same exclusion predicate (skipping excluded directories as well as files).
   - Pass `{ excluded: EXCLUDED, excludeMatch: isTransientLockName }` in `case-adopt.mjs` and `skipNamesMatch: (name) => isSessionLogName(name) || isTransientLockName(name)` in `case-export.mjs`.

2. **Atomic exclusive output (`BUG-391`)**:
   - Extract `buildTar(entries)` in `case-tar.mjs` (returning the deterministic tar `Buffer`) while keeping `writeTar(outFile, entries)` unchanged for existing callers/tests.
   - Update `writeAtomicOutput(target, content, { exclusive = false, existsMessage = null } = {})` in `case-ops.mjs` to set `0o600` on `tmp` and publish with `fs.linkSync(tmp, target)` when `exclusive === true` (translating `EEXIST` into `existsMessage`), falling back to `fs.renameSync(tmp, target)` when `exclusive === false`.
   - Pass `{ write: (content) => writeAtomicOutput(target, content, { exclusive, existsMessage }) }` as the second argument to `produceFn` in `withExternalCaseOutput`, and call `write(buildTar(entries))` in `case-export.mjs`.

## Alternatives

- **Using `fs.openSync(target, 'wx')` directly:** Rejected because partial writes on crash would leave a truncated `target` file; staging into sibling `tmp` + `fs.linkSync(tmp, target)` is both atomic (complete bytes on appearance) and exclusive (`EEXIST` on collision).
- **Holding a lockfile next to `--out`:** Rejected because `--out` can live in any user directory where leaving lockfiles is undesirable, whereas `linkSync` requires zero lockfiles.

## Risks / Trade-offs

- On filesystems without hardlink support (rare; not macOS APFS/HFS+ or Linux ext4/tmpfs), `linkSync` could return `EXDEV`/`EPERM`; since `tmp` is always created in `path.dirname(target)`, `EXDEV` cannot occur.

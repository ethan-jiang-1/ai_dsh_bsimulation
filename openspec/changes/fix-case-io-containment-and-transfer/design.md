# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-529` | POSIX symlink named `a\b.md` or external symlink pointing into case root | `assertContainedPath` splits `\` as `/` or skips symlink checks when `rawRel === null`, allowing read escape and outside overwrite | `tests/lib/run/paths.spec.mjs :: assertContainedPath blocks POSIX backslash symlinks and external symlinks into the case` |
| `BUG-524` | `bsim adopt` on `ingest` + `--inbox` case with `input/materials/manifest.json` | `EXCLUDED` filters `manifest.json` by basename at every depth, dropping nested ingestion manifest | `tests/lib/case/adopt.spec.mjs :: copyCaseInto preserves input materials manifest while excluding root manifest json` |
| `BUG-527` | `.tar` archive containing both `state.json` and `STATE.JSON` | `readTar` checks only case-sensitive equality, letting `STATE.JSON` overwrite validated `state.json` on APFS/NTFS | `tests/lib/case/case-export.spec.mjs :: readTar and importCase reject case-insensitive duplicate entry collisions` |

## Context

- Checked rejected: R-024, R-031 (deterministic software plane: case containment and case adopt/export/import I/O).

## Goals / Non-Goals

- Goal: Seal POSIX backslash and external-symlink bypasses in `paths.mjs`, exclude only root `manifest.json` in `case-adopt.mjs`, and reject case-insensitive duplicate tar entries in `case-tar.mjs`.
- Non-Goal: Alter tar binary format or non-case-root archive rules.

## Decisions

- `uncollapsedRelative` preserves literal `\` on POSIX (`path.sep === '/'`) and keeps `\` conversion only on Windows (`path.sep !== '/'`).
- When `rawRel === null` (target lies lexically outside both `resolvedRoot` and `canonicalRoot`), `assertContainedPath` throws `G18` if `rejectSymlinks` crosses an external symlink into `canonicalRoot` and `G17` otherwise.
- `countRegularTree` and `copyCaseFiltered` (`case-ops.mjs`) accept `excludedRel` (`path.relative` paths) so `case-adopt.mjs` excludes only root `'manifest.json'`.
- `readTar` tracks `seenLower` (`rel.toLowerCase()`) to fail closed before `files.set`.

## Alternatives

- Re-normalize relative paths with case-insensitive checks only in `importCase`: rejected because `readTar` is the shared archive parser used by multiple inspection paths.
- Check external symlinks only in `writeAtomic`: rejected because `assertContainedPath` is the single containment authority for both reads (`readTextResult`) and writes (`writeAtomic`).
- Promote to openspec/rejected/: no (bugs violate existing G17/G18 containment and case-transfer uniqueness contracts)

## Risks / Trade-offs

- Case-insensitive tar entry check assumes case files do not rely on distinct files differing only by ASCII case, which matches cross-platform macOS/Windows safety requirements.

## Migration Plan

none

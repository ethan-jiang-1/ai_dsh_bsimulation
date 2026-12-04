# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-523` | Migrated run presents `<migrated_from>/work/scratch.txt` at matching `seq` | `presentedFinal` only compares parent case dir and wrongly accepts non-FINAL file | `tests/lib/delivery/publish.spec.mjs :: moved case rejects non-FINAL presented file under migrated_from` |
| `BUG-525` | `adopt --move` deletes `migrated_from` on disk while local DSH log retains history | `fs.realpathSync(source)` throws `ENOENT`, failing valid `publishRun` | `tests/lib/delivery/publish.spec.mjs :: moved case reconciles deliverables FINAL after adopt move removes migrated_from` |

## Context

- Checked rejected: R-021, R-024 (deterministic software plane: log-first publish reconciliation via `lib/paths.mjs::canonicalPath`).

## Goals / Non-Goals

- Goal: Compare full target file path `canonicalPath(path.join(source, rel))` for migrated runs and eliminate `realpathSync` failure when `migrated_from` was deleted by `--move`.
- Non-Goal: Change log discovery or receipt format.

## Decisions

- Reuse `canonicalPath` (`packages/bizsim-pack/src/lib/paths.mjs`) inside `presentedFinal`, which resolves the deepest existing ancestor symlink (handling `/var -> /private/var`, `/tmp -> /private/tmp`) and preserves trailing non-existent segments after `adopt --move`.
- Delegate `isPresentedFinal` directly to `presentedFinal`, eliminating `realpathOrResolve` and removing raw `node:fs` escape hatches from `publish.mjs`.

## Alternatives

- Keep two separate `fs.realpathSync` / string fallback paths: rejected because it duplicates target-matching logic and breaks when `migrated_from` no longer exists.
- Promote to openspec/rejected/: no (local publish path canonicalization fix within existing evidence contract)

## Risks / Trade-offs

- Low risk: `canonicalPath` is already the repo-wide containment canonicalizer.

## Migration Plan

none

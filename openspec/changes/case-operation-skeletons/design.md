# Design

## Context

Change 1/3 (`case-io-domain-linter`) put the AST domain linter in place, but left `case-archive.mjs`, `case-export.mjs`, `case-adopt.mjs`, `commands/adopt.mjs`, `commands/migrate.mjs`, and `commands/pack.mjs` with line-level `no-raw-case-fs` exemptions and duplicated containment/staging logic. As a result, `adopt` still missed `assertRealPath` on its target workspace/runs chain, `pack --out` wrote directly without atomic staging or parent-symlink checks, and destructive CLI commands lacked explicit `destructive: true` declarations.

## Goals / Non-Goals

- **Goals**:
  - Centralize case-move boundary checks, empty-target `lstatSync` checks, staging, and rollback into a shared `case-ops.mjs` module under `packages/bizsim-pack/src/lib/` (`withCaseMove` + `withStagedCaseDir`).
  - Centralize external case-output checks (`assertOutputOutsideCase`, symlinked leaf and symlinked immediate parent refusal, overwrite policy, atomic staging) into `withExternalCaseOutput`.
  - Centralize identity stripping (`session_id: null` + `migrated_from`) for `import` and `migrate-case` into `transferCaseIdentity`.
  - Declare `destructive: true` on `clean`, `uninstall`, `archive`, `restore`, and `purge`, and require that declaration in `document-only`.
  - Add the 5-item surface-triggered adversarial check list to `_backlog/methods/bug-fix.md`.
- **Non-Goals**:
  - Altering `adopt`'s `session_id` behavior or `migrate-case`'s `logs/migration.json` schema.
  - Exhaustive command/gate/cockpit chaos matrix generation (owned by Change 3/3 `adversarial-fs-matrix`).

## Decisions

1. **Register `case-ops.mjs` under `packages/bizsim-pack/src/lib/` as a `CASE_IO_KERNEL_FILES` member**: `case-ops.mjs` is the single owner of directory-level move/staging primitives (`renameSync`, `mkdtempSync`, `rmdirSync`, `rmSync`, `lstatSync`) so callers (`case-archive.mjs`, `case-export.mjs`, `case-adopt.mjs`, `commands/adopt.mjs`, `commands/migrate.mjs`, `commands/pack.mjs`) delegate to `case-ops.mjs` instead of carrying raw `fs` calls or `bizsim-lint-allow` exemptions.
2. **Preserve macOS `/var -> /private/var` temp compatibility in `withExternalCaseOutput`**: External outputs (`--out`) may legitimately live under `os.tmpdir()` where `/var` is a system symlink; therefore `withExternalCaseOutput` refuses a symlinked `target` leaf, a symlinked immediate `path.dirname(target)` parent (or any symlinked created segment), or an existing non-regular target, plus `assertOutputOutsideCase`, rather than walking above `os.tmpdir()`.
3. **Require `destructive: true` on `DESTRUCTIVE_COMMANDS` in `document-only.mjs`**: Any command in `DESTRUCTIVE_COMMANDS` missing `destructive: true` fails `no-ambient-default-in-destructive-cli`, guaranteeing the command schema and linter stay coupled.
4. **Preserve `copyCaseInto(source, target, deps)` signature in `case-adopt.mjs`**: `tests/lib/case/adopt.spec.mjs` calls `copyCaseInto` directly with `{ cp, rename }` failure injectors; `withCaseMove` / `withStagedCaseDir` keeps `deps` injectable while `commands/adopt.mjs` passes the full `assertRealPath` / `assertCaseTarget` / `assertRunSetChild` checks through `withCaseMove`.

## Alternatives

- **Keep duplicating `assertRealPath` + staging in each command**: rejected — directly caused `BUG-215..225` and left `adopt` unguarded on target parents.

## Risks / Trade-offs

- **Risk**: Tightening `adopt` to call `assertCaseTarget` / `assertRunSetChild` / `assertRealPath` could reject an unusual test fixture. **Mitigation**: All `adopt` targets in `commands/adopt.mjs` already build `<workspace>/runs/<name>`, and `adopt.spec.mjs` tests `copyCaseInto` directly at `<tmp>/runs/case-old` which passes `assertRunSetChild`.

## Migration Plan

Land Change 2/3, re-cut `export-dist`, verify `pnpm verify` + `pnpm test` + `pnpm test:mutants` + independent subagent review, archive 2/3, then open Change 3/3 (`adversarial-fs-matrix`, `--no-spec`).

# Tasks

## 1. Resolver and guards

- [x] 1.1 Add `scripts/bsim/workspace.mjs` with `qualifiesAsRunSet`, `qualifiesAsWorkspace`, `resolveTarget`, `assertWorkspace`, `assertRunPlacement`; verified by the new table-driven test in 4.1.
- [x] 1.2 Add `assertWorkspace`/`assertRunPlacement` to `src/lib/paths.mjs` and keep `assertCaseRoot` for legacy calls; verified by the protected-root cases in 4.1.
- [x] 1.3 Make `setup.json` validation accept an absent `casesRoot` and an optional `workspace`; verified by 4.3.

## 2. Command wiring

- [x] 2.1 `bsim setup`: replace `--data` with `--workspace`, resolve and record the workspace, create no data root, and fail `--data` with the actionable message; verified by 4.3.
- [x] 2.2 `bsim list` / `bsim index` / `bsim doctor`: resolve through `resolveTarget`, read legacy `BSIM_CASES` as a run set, and fail with the three commands when nothing resolves; verified by 4.1.
- [x] 2.3 Add `bsim adopt <case> --workspace W [--move] [--slug]` and register it; verified by 4.2.

## 3. Documentation of this change

- [x] 3.1 Update `docs/design/80-case-data.md` placement rows and `docs/guides/66-standalone.md` resolution paragraph; verified by `pnpm verify` docs-links.
- [x] 3.2 Add the `docs/spec-trace.md` rows for the four changed requirements; verified by `pnpm test` (spec-trace test).

## 4. Tests

- [x] 4.1 `tests/cli/workspace-resolve.test.mjs`: the nine-row resolution table, nesting, symlink, legacy run set, multi-profile, no-match message; verified by `pnpm test`.
- [x] 4.2 `tests/cli/adopt.test.mjs`: copy keeps the source hash, `--move` verifies then removes, collision refuses, migration audit written; verified by `pnpm test`.
- [x] 4.3 `tests/cli/setup-workspace.test.mjs`: recorded workspace, no data root created, `--data` error text, old record still readable; verified by `pnpm test`.

## 5. Closeout

- [x] 5.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from the actual output.

## Delivery Record

- 外部行为: `bsim setup --workspace <dir>` records `workspace {path}` and creates no data root; `bsim list`/`index` resolve an explicit workspace, `BSIM_WORKSPACE`, or the recorded workspace before the legacy chain; `bsim adopt <case> --workspace <dir>` copies (or `--move`s) a run into `<ws>/runs` with `logs/migration.json`; `--data`/`BSIM_CASES` stay readable with one deprecation warning.
- 影响面: `scripts/bsim/workspace.mjs` (new classifier), `commands/setup.mjs`, `commands/runs.mjs`, `commands/adopt.mjs`, `commands/doctor.mjs`, `env.mjs` record validation; legacy case roots keep working.
- 实际跑了什么: `node --test tests/cli/workspace-resolve.test.mjs` (8/8), `tests/cli/read-path.test.mjs` + `tests/cli/runs.test.mjs` (19/19), `tests/cli/adopt.test.mjs` (4/4), setup/doctor groups (39 + 23 + 1 new end-to-end), full `pnpm test` 769 pass / 0 fail before the doctor row and the new test, `pnpm verify` 13 gates PASS, `pnpm openspec:check` PASS.
- 未执行的检查: a sandbox write-boundary observation (host has no usable backend; see P0 evidence), and the docs updates in group 3 (landing with the next round).

## Deviation Register

- none: no deviation yet

# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/case/case-archive.spec.mjs` :: `archive rolls back the move when the audit append fails`
- [x] 1.2 `tests/lib/case/case-archive.spec.mjs` :: `restore rolls back the move when the audit append fails`

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/lib/case-archive.mjs`: archive rolls the move back and removes the sidecar when the append fails
- [x] 2.2 `packages/bizsim-pack/src/lib/case-archive.mjs`: restore rolls the move back and keeps the sidecar when the append fails
- [x] 2.3 the run-protocol delta: a move and its audit row are one action; the unwritable-log scenario

## 3. Sighting

- [x] 3.1 Real entry: a run with `logs/checks.md` as a directory fails `archiveCase`/`restoreCase` and stays where the error says
- [x] 3.2 Falsifier: remove the rollback; both named regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-131/139; record RED then GREEN per card
- [x] 4.3 `pnpm test:spec`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim archive`/`bsim restore` are transactional with their audit row — when `logs/checks.md` cannot be written, the move is rolled back (archive removes its sidecar; restore keeps it) and the error says so, so the command's "failed" matches the tree; the success path is unchanged.
- 影响面: `packages/bizsim-pack/src/lib/case-archive.mjs`, `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two tests run by name before the fix (both red: the case was moved and the command failed); after the fix both pass and the file's 6 tests pass; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:checks` (50 files; artifact lag only before the re-cut); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-131/139.
- 证据坐标: `tests/lib/case/case-archive.spec.mjs` :: `archive rolls back the move when the audit append fails`, `restore rolls back the move when the audit append fails`.
- 先红检查: before the fix, with `logs/checks.md` a directory, `archiveCase` left the case under `.archive/` with its sidecar while throwing, and `restoreCase` left it in the run set while throwing; each test failed at its "stays in place" assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (lifecycle move).

## Deviation Register

- none: no deviation; the destination naming, sidecar schema, lock check, and successful audit row are unchanged.

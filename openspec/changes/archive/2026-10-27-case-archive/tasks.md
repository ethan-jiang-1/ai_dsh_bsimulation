# Tasks

## 1. Archive and restore

- [x] 1.1 Add `case-archive.mjs` with archive/restore/purge and a schema-1 sidecar; verify archive moves to `.archive`, list hides it, restore returns it, and a target collision refuses.
- [x] 1.2 Refuse a live `.bsim.lock`, a non-case, and an archive path outside `.archive`; verify each failure leaves the case in place.
- [x] 1.3 Append `archive`/`restore` rows to `logs/checks.md`; verify the rows and that no session log is touched.

## 2. Purge and CLI

- [x] 2.1 Add `purge --id <run_id> --yes` with an `.archive/_audit.jsonl` row; verify a wrong id, a missing `--yes`, and a normal case are refused.
- [x] 2.2 Register `archive`/`restore`/`purge` and update `bsim --help`; verify the CLI test list.
- [x] 2.3 Update the data card, README, run manual, install manual, and guide 67 with the lifecycle and the retention non-goal.

## 3. Closeout

- [x] 3.1 Run the focused tests and `pnpm verify`/`pnpm test`/`pnpm openspec:check`.
- [x] 3.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: `bsim archive` moves a case under `<root>/.archive` with a sidecar; `restore` returns it; `purge` requires the archived run id and `--yes` and writes an audit row; no session log is touched.
- 影响面: case-archive, archive/restore/purge commands, CLI, data card, README, manual, guide 67.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (542 pass), `pnpm openspec:check` PASS; focused `tests/lib/case-tar.test.mjs`, `tests/cli/export.test.mjs`. archive/list/index/restore/purge/lock/audit tests.
- 未执行的检查: cross-filesystem rename; a Windows archive path; automatic retention/prune (declared out of scope).

## Deviation Register

- none: retention/prune is explicitly out of scope; archive is a move and purge is the only delete.

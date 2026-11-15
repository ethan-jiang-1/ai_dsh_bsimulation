# Tasks

## 1. Preflight

- [x] 1.1 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer without scripts/bsim/cli.mjs`
- [x] 1.2 Stat the installed CLI and require a regular file before writing the record

## 2. Sighting

- [x] 2.1 Real entry: run `bsim setup` against a fake profile with a missing CLI and against a directory at the CLI path; record the refusal and the untouched record path
- [x] 2.2 Falsifier: remove the CLI stat; the named setup test must go red; restore the fix

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red BUG-077-setup-records-missing-cli`; record RED/GREEN
- [x] 3.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim setup` refuses a selected pack layer whose `scripts/bsim/cli.mjs` is missing or not a regular file, before writing the record.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new setup case (RED before the stat, GREEN after); `pnpm backlog:prove-red BUG-077-setup-records-missing-cli`; `pnpm test:spec`; `pnpm test:checks`; `pnpm test:e2e`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer without scripts/bsim/cli.mjs`; prove-red output
- 先红检查: before the fix setup exited 0 and wrote `setup.json` for a layer with no CLI; the new case failed on the exit code and the written record.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation

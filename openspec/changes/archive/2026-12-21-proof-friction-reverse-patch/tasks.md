# Tasks

## 1. Reverse-patch generator and per-change attribution

- [x] 1.1 Add `tools/backlog/reverse-patch.ts` + `pnpm backlog:reverse-patch` (base from the change opening commit; archived changes end at the archive commit; `--path` narrowing; default excludes `tests/`; `git apply --check` before output).
- [x] 1.2 Add `changeFileManifest` in `checks/gates/openspec.ts` and wire `归属文件` into `checkChangeShape`'s changed-files set.
- [x] 1.3 Add `tests/checks/backlog/reverse-patch.test.ts` and the manifest cases in `tests/checks/openspec/archive-change.test.ts`.
- [x] 1.4 Document `归属文件` in the tasks template, `openspec/AGENTS.md`, and `docs/engineering/dev-loop.md`.
- [x] 1.5 Run the affected tests, `pnpm test:checks`, `pnpm test:spec`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm backlog:reverse-patch BUG-xxx` prints a fenced reverse patch that passed `git apply --check`; a shared-commit change with `归属文件` reconciles `影响面` against its own files.
- [x] 2.2 Falsifier: without the manifest the shared-commit change errors `omits modified core file`; a dirty working tree makes `git apply --check` fail.

## Delivery Record

- 外部行为: `pnpm backlog:reverse-patch <card-id>` 输出按卡、经 `git apply --check` 验证的 reverse patch（`--path` 窄化，缺省用 change 的 `影响面` 减去 `tests/`）；`Delivery Record.归属文件` 让共享 commit 的 change 只对账自己的文件，`影响面` 不再被并集 diff 误报。
- 影响面: `tools/backlog/reverse-patch.ts`, `tools/openspec/archive-change.ts`, `checks/gates/openspec.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/README.md`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/AGENTS.md`, `openspec/methods/bug-fix.md`, `docs/engineering/dev-loop.md`, `package.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shared-commit attribution drift / reverse patch no longer applies
- 选层理由: the generator is exercised on a temp git repo and the manifest through `checkChangeShape`/`impactReconciliationErrors` in tests/checks; no runtime, browser, or model.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/reverse-patch.test.ts tests/checks/openspec/archive-change.test.ts` = 6 + 16 tests passed; `pnpm test:checks` = 105 files / 870 tests; `pnpm test:spec` = 158 files / 1590 tests; `pnpm verify` = 32 gates PASS.
- 证据坐标: `tools/backlog/reverse-patch.ts`, `checks/gates/openspec.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/openspec/archive-change.test.ts`
- 先红检查: 把 `checkChangeShape` 的 `reconciledFiles` 改回 `changedFiles`（去掉 manifest 窄化）→ archive-change 测试 1 failed / 15 passed（共享 commit 报 `omits modified core file`）；恢复后 16 passed。`reverse-patch` 的脏树反例在 `reverse-patch.test.ts` 内断言 `git apply --check` 失败。
- 未执行的检查: `pnpm test:e2e`, `pnpm test:mutants`, `pnpm verify:ci` (not required for this checks/tools/docs-only change).

## Deviation Register

- none: all acceptance criteria landed as scoped; no deviation from the issue's change map.

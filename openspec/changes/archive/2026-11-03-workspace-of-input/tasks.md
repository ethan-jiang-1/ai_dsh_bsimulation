# Tasks

## 1. One resolver

- [x] 1.1 Red: `tests/cli/workspace-resolve.test.mjs` fails a run set passed as `--workspace`; `tests/cli/setup.test.mjs` fails doctor on the same input
- [x] 1.2 `lib/workspace.mjs`: `workspaceOfInput(value, source)` refuses a run set and names the parent
- [x] 1.3 `runs.mjs` and `doctor.mjs` call it; doctor renders the refusal as `FAIL workspace`
- [x] 1.4 `docs/spec-trace.md`: one row for the new `deployment` requirement

## 2. Closeout

- [x] 2.1 `pnpm openspec:archive workspace-of-input --issue 2026-11-03-run-set-accepted-as-workspace --close --review agent`
- [x] 2.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: 把 run set 当 `--workspace` 传时，`list`/`index`/… 与 `doctor` 都报错并点名父目录
  （"… is a run set, not a project directory; pass <parent>"），不再出现 `(no runs)` 或
  `PASS run-set: .../runs/runs`。项目目录、祖先发现、setup 记录路径行为不变。
- 影响面: `packages/bizsim-pack/src/lib/workspace.mjs`、`scripts/bsim/commands/runs.mjs`、
  `scripts/bsim/commands/doctor.mjs`、`tests/cli/workspace-resolve.test.mjs`、
  `tests/cli/setup.test.mjs`、`docs/spec-trace.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/workspace-resolve.test.mjs` 与
  `tests/cli/setup.test.mjs`（含新负例）；`pnpm openspec:check` PASS；`pnpm verify` 15 gates PASS；
  `pnpm test` 全绿。
- 未执行的检查: 没有在 Windows 上跑（路径大小写/符号链接差异未覆盖）。

## Deviation Register

- none: 未偏离。

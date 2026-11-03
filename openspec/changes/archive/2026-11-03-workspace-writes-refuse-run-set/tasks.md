# Tasks

## 1. One predicate for writers and readers

- [x] 1.1 Red: `tests/cli/init-workspace.test.mjs` expects a run set to be refused with nothing written; `tests/lib/cockpit/new-case.test.mjs` expects the host route to refuse
- [x] 1.2 `lib/workspace.mjs`: `refuseRunSet(resolved, shown)`; `assertWorkspace` and `workspaceOfInput` both call it
- [x] 1.3 `docs/spec-trace.md`: one row for the new `deployment` requirement

## 2. Closeout

- [x] 2.1 `pnpm openspec:archive workspace-writes-refuse-run-set --issue 2026-11-03-init-writes-a-nested-run-set --close --review agent`
- [x] 2.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: `bsim init`、`bsim setup`、`bsim adopt` 与宿主 `POST /bizsim/cases/new` 对
  "把 run set 当 workspace" 的输入一律拒绝并点名父目录，且在第一次写之前失败——不再创建
  `<runSet>/runs/case-x` 这种没人能列出来的平行 run set。
- 影响面: `packages/bizsim-pack/src/lib/workspace.mjs`、`tests/cli/init-workspace.test.mjs`、
  `tests/lib/cockpit/new-case.test.mjs`、`docs/spec-trace.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/init-workspace.test.mjs tests/lib/cockpit/new-case.test.mjs`；
  `pnpm openspec:check` PASS；`pnpm verify` 15 gates PASS；`pnpm test` 全绿。
- 未执行的检查: 没有在 Windows 上跑；没有为 `adopt` 单独写负例（它与 `init` 共用
  `assertWorkspace`，由 `init` 的负例覆盖该谓词）。

## Deviation Register

- none: 未偏离。

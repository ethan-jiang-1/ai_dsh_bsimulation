# Tasks

## 1. Implementation

- [x] 1.1 Write failing RED tests in `tests/contracts/cockpit-settings-client.spec.mjs` and `tests/cli/workspace-resolve.spec.mjs` for `<Documents>/deepseek-harness/default-workspace` and `.desk/state.json`.
- [x] 1.2 Update `qualifiesAsRunSet` in `packages/bizsim-pack/src/lib/workspace.mjs` to ignore dot-prefixed hidden directories, and update `isDshDefaultWorkspace` in `packages/bizsim-pack/src/cockpit/routes.mjs` to recognize `<Documents>/deepseek-harness/default-workspace`.
- [x] 1.3 Verify GREEN across targeted specs, prove RED with `pnpm backlog:prove-red`, update `docs/spec-trace.md`, and archive cleanly.

## 2. Sighting

- [x] 2.1 Real entry:冷启动 `$DSH_HOME` 打开 Composer `SettingsEntry` 与右侧 `推演设置` 标签页，默认工作区 `<Documents>/deepseek-harness/default-workspace`（含 `.desk/state.json`）返回 `code: 'dsh-default-workspace'` 且展示中性 `No workspace` / 未选项目引导。
- [x] 2.2 Falsifier: 回退 `routes.mjs` / `workspace.mjs` 改动后重跑 `cockpit-settings-client.spec.mjs` 与 `workspace-resolve.spec.mjs`，必须变红。

## Delivery Record

- 外部行为: `GET /bizsim/run-settings` returns `200 { settings: null, code: 'dsh-default-workspace' }` for `<Documents>/deepseek-harness/default-workspace` and `qualifiesAsRunSet` ignores hidden dot-dirs like `.desk/state.json`.
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/cli/workspace-resolve.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs tests/cli/workspace-resolve.spec.mjs` (34/34 pass), `pnpm typecheck` PASS, `pnpm openspec:check`
- 证据坐标: `tests/contracts/cockpit-settings-client.spec.mjs` (`DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly`), `tests/cli/workspace-resolve.spec.mjs`
- 先红检查: confirmed RED (`true !== false` and `'Settings · Unavailable▾'`) before fix
- 未执行的检查: none

## Deviation Register

- none: matches plan Step 1

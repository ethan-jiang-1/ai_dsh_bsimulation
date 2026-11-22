# Tasks

## 1. Lock the transient viewer

- [ ] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page opens a transient viewer session`（当前 `openCase` 传 `workspaceId`）
- [ ] 1.2 `openCase` 用 `cwd: workspacePath`；`cases.mjs` 传 `item.workspace.path`
- [ ] 1.3 重建 `client.js`；更新 `checks/test/suite-census.json`

## 2. Sighting

- [ ] 2.1 Real entry: Cases 打开 case-rich，Cockpit 可读；同一 workspace 的「新会话」投影 404 `no-run`
- [ ] 2.2 Falsifier: 把 viewer 建回 `workspaceId`，`the cases page opens a transient viewer session` 转红

## Delivery Record

- 外部行为: a Cases-page case viewer is created on the project cwd but is not a workspace session member; the main view opens it and the right-sidebar cockpit reads the case; a following new session is a different session with no case.
- 影响面: `packages/bizsim-pack/src/client/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`, `openspec/specs/cockpit/spec.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and `prove-red` recorded after the fix
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page opens a transient viewer session`
- 先红检查: `openCase` passes `workspaceId`; the Cases surface does not pass `workspacePath`
- 未执行的检查: J12 page observation if the dev GUI is unavailable; full `verify` and the release-clean full test after the Wave 5 release cut

## Deviation Register

- none: no deviation

# Tasks

## 1. Retire a prior blank viewer on the host

- [x] 1.1 Red: `tests/lib/host/host-workspace.spec.mjs` :: `enterSession view retires a prior blank viewer and leaves the owner session`（修复前 enter 不接收/不处理 candidates；actual `[]`，expected `['session-stale-0002']`）
- [x] 1.2 `enterSession` 接收有界 `candidates`，在 view 绑定后退役“成员 + 无 turn/无用户消息 + 最后一个 working-directory/change 是本 workspace 的任一 run + 该 run 的 owner 不是它”的会话；2 s 总预算 + 500 ms 单次读取；失败不阻断 view；观察 lease 用 `Symbol.dispose` 释放
- [x] 1.3 `/bizsim/session/enter` 把 `candidates` 传进 `enterSession`；保持 bind 路径不变

## 2. Offer the right candidates from the Cases open flow

- [x] 2.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page offers prior blank workspace members for retirement`（修复前 enter body 没有 candidates；actual `undefined`，expected `['session-stale']`）
- [x] 2.2 `openCase` 用与 DSH 复用谓词相同的条件（blank + cwd===workspace + 成员 + 未归档）计算候选，按 projection 的 `workingDirectory === run` 优先；重建 `client.js`

## 3. Contract and sighting

- [x] 3.1 归档时把新 requirement 的 proof row 加进 `docs/spec-trace.md`（delta 合并后才合法；归档命令合并 spec 后、同一个 closeout 提交里加）；`pnpm openspec:check`
- [x] 3.2 Real entry: dev GUI 在 `runtime/e2e-operator/project` 上打开 `case-rich`，三个 pre-fix viewer 写入 `archivedSessionIds`（`session-6243c8a1…`、`session-07535377…`、`session-394a07db…`）；`state.session_id` 不变
- [x] 3.3 Falsifier: 反向补丁（见 BUG-223 红绿证据）让 host 用例转红；`pnpm backlog:prove-red BUG-223-stale-blank-viewer-reuse` -> RED (not ok 1 - enterSession view retires a prior blank viewer and leaves the owner session) then GREEN

## Delivery Record

- 外部行为: a case opened read-only retires a prior blank workspace viewer for that case; the run owner's blank session, the case, and `state.session_id` are unchanged, and the next new session cannot reuse the retired viewer.
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/constants.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `docs/spec-trace.md`
- 验收面: L0 + L1
- 证据等级: deterministic test
- 实际跑了什么: host red `not ok 1 - enterSession view retires a prior blank viewer and leaves the owner session`（actual `[]` vs `['session-stale-0002']`）；client red（actual `undefined` vs `['session-stale']`）；green: host-workspace 14/14（含 another-run viewer + owner drafts）, cockpit-client 46/46, client-modules 4/4；`pnpm test:census` 185 suites；real entry: J10 在 fixture workspace 上打开 `case-rich` 后，`workspace.json` 的 `archivedSessionIds` 增加上述三个 id，`case-rich/state.json` 的 `session_id` 仍为 `session-a7dc…`；host 用例同时证明另一个 run 的旧 viewer 被退役、两个 run 的 owner 草案不被退役
- 证据坐标: `tests/lib/host/host-workspace.spec.mjs` :: `enterSession view retires a prior blank viewer and leaves the owner session`; `tests/contracts/cockpit-client.spec.mjs` :: `the cases page offers prior blank workspace members for retirement`; `runtime/harness-home/storages/workspace.json` (archivedSessionIds)
- 先红检查: `enterSession` 无 candidates 路径；Cases open body 无候选；两处均由新回归在修复前转红
- 未执行的检查: J12 页面断言（当前 probe 的 New session 选择器点不到 `aria-label="新建会话"` 的控制；改成 aria/前缀匹配后按钮打开会话命令入口，不是直接建会话，需单独改 probe）；完整 `pnpm verify`/`pnpm test`（本轮只跑了两条 spec 车道、client-modules 与 census）

## Deviation Register

- none: no deviation from the approved scope; the J12 page assertion is an unexecuted check, not a change in the contract.

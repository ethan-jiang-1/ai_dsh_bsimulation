---
status: 已修
opened: 2026-11-13
severity: P1
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-038: Cases 打开案件时丢掉 runPath 和 view 模式

## 症状

在 Cases 列表点「打开」时，客户端只创建了一个以 workspace 为 cwd 的 session，
**没有** POST `/bizsim/session/enter`：

- 多 run 的 workspace 里，投影按 workspace 解析得到
  `multiple runs in this workspace; bind one with /bizsim/session/enter`，点开的不是所点案件；
- 已属于别的 session 的案件（`session: 'linked'`）本应发 `mode: view`，实际既没有
  `runPath` 也没有 `view`，所以既不会进入只读视图，也拿不到该 run。

复现时 `sessions.create` 收到 `{workspaceId:'w1', agentPreset:'lead'}`，后续
`uiWorkspace.openSession('session-new')`；`fetch` 只有 `/bizsim/cases`，`enter` 调用数为 0。

## 根因

`surfaces/cases.mjs` 的 `openSelected` 调用
`props.openCase(workspaceId, runPath, { view: row.session === 'linked' })`，但
`registration.mjs:20` 提供给 `Cases` 的 `openCase` 是：

```js
var openSelected = function (workspaceId) { return openCase(ctx, workspaceId); };
```

它只接收一个参数，`runPath` 和 `view` 在 wrapper 里被丢掉；`openCase` 因此走
`if (!runPath) return sessionId` 分支。`session-open-view` 的本地 `openSelected`
改对了，但注册层的 wrapper 没改，端到端路径没有覆盖。

## 复现

```sh
node runtime/tmp/explore/round22-open-case.mjs
# case cards: 2
# sessionsCreated: [{"workspaceId":"w1","agentPreset":"lead"}]
# opened: ["session-new"]
# fetch: [{"method":"POST","url":"/bizsim/cases",...}]
# enter calls: 0
```

脚本用真 bundle 的 hook harness 挂载 Cases 注册项，mock `/bizsim/cases` 返回同一
workspace 的两个 run（case-a linked、case-b unlinked），点击第二张卡。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 只直接测 `exported.openCase` 的三个参数，
`tests/contracts/cockpit-first-screen.spec.mjs` 只断言源码里出现
`openSelected(item.workspace.workspaceId, item.row.path, item.row.session === 'linked')`；
两处都没有穿过 registration wrapper 渲染 Cases 并点击。缺的是**注册层到 Cases 的
接线**，不是 `openCase` 或 Cases 本地函数。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: clicking a case passes its run path and view mode to openCase
- 覆盖：挂载 Cases 注册项，点 linked/unlinked 两行，断言 `/bizsim/session/enter` 收到对应 `run`，linked 行为 `mode: 'view'`、unlinked 行为 `mode: 'bind'`。
- 修好 wrappers：`registration.mjs` 的 `openSelected` 接收
  `(workspaceId, runPath, view)` 并转发 `{ view: Boolean(view) }`。
- `pnpm test` 与 `pnpm verify:fast` 仍绿。

## 修复关联

- 期望 `fix: direct`（客户端一处签名/转发；不改宿主语义）。
- 端到端 oracle：`openspec/specs/cockpit/spec.md` 的
  `The client binds the run created by its session` 及 `session-open-view` 的
  `mode: view` 场景；D125。
- 证据（2026-11-14，direct）: `tests/contracts/cockpit-client.spec.mjs` :: clicking a case passes its run path and view mode to openCase 先红后绿；`pnpm test` 全lane通过。

# BUG-2: Decision view shows "No workspace"

> 严重级别: P1 | 发现: 2026-10-23 | 状态: 已修 
> 修复: none (0-change implementation fix; C2 archived)

## 症状

Opening the `Decision` conversation view on a non-blank v9 session rendered
"No workspace" instead of the case. The sidebar `Brief` rendered the same case
correctly. The live E2E verification found it before the final screenshots.

## 根因

The `conversation.view` `inject` callback read
`ctx.sessions.binding(sessionId).session.cwd`. `SessionFace` has no `cwd`
field; the cwd is on the client session-list summary
(`ctx.sessions.list.getSnapshot().byId[sessionId].cwd`). The view received
`cwd: undefined` and took the no-workspace branch.

## 复现

1. v9 case with a brief (`runs/sample-4`), non-blank session.
2. Open the right sidebar `Brief`; click the `Decision` tab.
3. Before the fix: "No workspace". After the fix: the full case renders.

## 修好判据

The `Decision` view renders the same case as the sidebar `Brief` from one store.
Live evidence:
[`decision-1280.png`](../_archive/research/evidence/2026-10-23-cockpit-v2-live/decision-1280.png)
and
[`decision-390.png`](../_archive/research/evidence/2026-10-23-cockpit-v2-live/decision-390.png).

## 修复关联

- none: 0-change implementation fix in `packages/bizsim-pack/src/client/client.js`
  (read `ctx.sessions.list.getSnapshot().byId[sessionId].cwd`). The archived C2
  contract already required the view to read the same store; no new contract.
  The contract test now covers the `sessions.list` shape.

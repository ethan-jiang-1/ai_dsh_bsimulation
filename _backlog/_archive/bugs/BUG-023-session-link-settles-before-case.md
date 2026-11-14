---
status: 已修
opened: 2026-11-12
severity: P2
fix: session-link-retry
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: No-case event no longer settles; later case auto-links through the event stream; host-session-link test, pnpm test 1082 pass, verify:fast PASS
---

# BUG-023: host auto-link 在 case 尚未创建时就把 session 标记为 settled

## 症状

新会话先发生一轮对话（此时还没有 case），host 的 `installSessionLink` 在
`session/event` 里用 `resolveRunForSession` 找不到 run，就把 session 加进
`settled`。之后同一会话按 H0 建案，再发事件时 `settled` 让它直接 return，
不会自动链接：

```json
{ "session_id": null, "warnings": [] }
```

`start` 技能正常情况下会显式执行 `bsim session`，所以这条不是主路径的必须失败；
但它是 host 自动链接的兜底：`DSH_SESSION_ID` 缺失、`bsim session` 失败或 Cases
入口依赖自动链接时，run 会一直 unlinked，客户端只能靠 `/bizsim/session/enter`
或人工恢复。

## 根因

[`installSessionLink`](../../packages/bizsim-pack/src/host/session-link.mjs#L38) 的
`attempt`：

```js
const caseDir = resolveRunForSession(...).run ?? null;
if (!caseDir) {
  // Not a case workspace: nothing to link, and no later retry is useful.
  if (remember) settled.add(sessionId);
  return;
}
```

注释的假设不成立：H0 的 case 是在同一个 session 里**之后**创建的，第一轮事件时
没有 run ≠ 永远没有 run。`settled` 只应表示「已经成功链接」或「已确认不可恢复」，
不能表示「现在还没建案」。

## 复现

```sh
node runtime/tmp/explore/round3-session-link-settle.mjs
# {"session_id": null, "warnings": []}
```

脚本：project workspace 无 run；写 session log；触发 `session/event`（settle）；
再 `initRun` 创建 case、更新 session log 的 workingDirectory；再触发
`session/event`；`state.session_id` 仍为 null。

## 修好判据

- 无 case 的 `session/event` 不再把 session 标记为 settled；同一 session 后面的
  事件能看到新建的 run 并自动链接（更新 session log 的 workingDirectory 后）。
- 成功链接、同一 session 的重复事件仍保持幂等；`attachSession` 的 owner 拒绝仍
  走 warning。
- 测试：host-session-link 增加「先无 case、后建 case」的恢复用例；
  `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: session-link-retry`（已归档，2026-11-13；review: agent）。修复：
`installSessionLink` 在无 case 时不再 `settled.add`，只 return；同一 session 后续的
`session/event` 重新解析 workspace 并自动链接；成功链接仍幂等，owner 拒绝仍走
warning。证据：`tests/lib/host/host-session-link.test.mjs :: a session with no case at
the first event links after the case is created`；change 记录 `pnpm test 1082 pass /
verify:fast PASS`。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) X3。

---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-store-lifecycle
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Empty cwd clears the settings workspace and falls back; hook test, pnpm test 1080 pass, verify:fast PASS
---

# BUG-031: 会话 cwd 清空后设置页仍写旧 workspace

## 症状

设置页/入口从 session A 的 workspace 打开后，如果会话切换到没有 `cwd` 的状态
（新会话尚未选 workspace，或会话摘要暂时缺 cwd），`useSessionWorkspace` 仍保留 A：

- 页面继续显示 A 的 settings；
- 用户改一个值，POST 写到 A 的 `_run-settings.json`；
- 不会回落到 `/bizsim/workspace` 或显示「没有工作区」。

同一 sessionId 从 A → 无 cwd 的切换是最容易触发的；A → B 的切换有 effect 更新，
所以问题只在「新 cwd 为空」这一支。

## 根因

[`useSessionWorkspace`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L190)：

```js
React.useEffect(function () {
  if (currentCwd) setWorkspace(currentCwd);
}, [currentCwd]);
```

只处理 truthy 值；`currentCwd === undefined` 时既不更新也不清空，`workspace` 保持
旧值。后续 `/bizsim/workspace` fallback 也因 `workspace` 非空而不执行。

## 复现

```sh
node runtime/tmp/explore/round2-store.mjs
# R2-4 stale workspace: kept old workspace after cwd cleared
# gets=/bizsim/run-settings?workspace=%2Ftmp%2Fbsim-explore-ws-a
```

脚本先以 cwd=A 挂载设置页，再以 cwd=undefined 重渲染；仍然是 A 的 GET，没有新
workspace 读取。

## 修好判据

- `currentCwd` 变为空时清空 workspace，并允许 `/bizsim/workspace` fallback 或显示
  `settings.noWorkspace`；不得继续读写旧 workspace。
- `currentCwd` A → B 的切换仍正确；A → 空 → B 不残留 A。
- 测试：cwd 清空后不再发 A 的 GET/POST；空态显示 noWorkspace；恢复 B 后读 B。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-store-lifecycle`（已归档，2026-11-13；review: agent）。修复：
`useSessionWorkspace` 在 `currentCwd` 变为空时清空 workspace，允许
`/bizsim/workspace` fallback 或显示 `settings.noWorkspace`；A → B 与 A → 空 → B
都不残留 A。证据：
`tests/contracts/cockpit-settings-client.test.mjs :: clearing the session cwd clears
the settings workspace`。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X2。

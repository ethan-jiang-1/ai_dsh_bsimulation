---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Brief checks response.ok and resets bindRef; effect depends on failure object; static contract test, pnpm test 1085 pass, verify:fast PASS
---

# BUG-011: 客户端 bind 失败后不重置，session 可能永久未绑定

## 症状

`Brief` 在收到 `no-run` 后找到本 session 创建的 run，调用
`POST /bizsim/session/enter`。如果这次请求返回非 2xx（host 刚重启、agent 暂不可用、
working-directory 服务未就绪等），客户端：

- 把 `bindRef.current` 设成 `sessionId|runPath`；
- 不检查 `response.ok`，仍然 `view.reload()`；
- `.catch` 只处理网络 reject，不处理 4xx/5xx。

因为 bind effect 的依赖是 `view.failure.code`（仍是 `no-run`），下一次投影轮询不会
重跑 effect；`bindRef` 又是 token，即使重跑也会跳过。结果 run 已创建、session 却
永久 unbound，panel 一直显示“没有案件”，直到刷新页面或切换 session。

## 根因

[`Brief`](../../packages/bizsim-pack/src/client/parts/50-surfaces-brief.js#L13)：

```js
fetch('/bizsim/session/enter', ...).then(function () {
  if (typeof view.reload === 'function') view.reload();
}).catch(function () { bindRef.current = null; });
```

- 没有 `response.ok` 检查；
- 非 2xx 走 `.then`，token 不清；
- effect deps `[sessionId, cwd, view.failure.code]` 不随投影轮询变化（failure 是新的
  对象但 `.code` 字符串相同）。

## 复现

静态路径足够明确；live 复现可用一个返回 400 的 `/bizsim/session/enter` 后观察
panel 持续 `no-case`。本轮以 source contract + 代码路径为证据。

## 修好判据

- bind 响应非 2xx 时清 `bindRef.current`，不把这次尝试当成成功；
- 投影轮询能触发下一次 bind 尝试（effect 依赖使用 failure 对象/轮询快照，而不是
  只依赖 code）；
- 成功路径仍只 bind 一次；永久 4xx 不应无限高频繁请求（至少每个投影轮询一次）；
- 测试：source contract 断言 `response.ok` 检查与失败重置；现有
  `cockpit-client` / `cockpit-first-screen` 测试保持绿；
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct` — `Brief` now checks `response.ok`, clears `bindRef.current` on a
refusal, and depends on the projection `failure` object so the next poll can
retry. Test: `tests/contracts/cockpit-first-screen.test.mjs` :: a refused bind
resets and remains retryable. Targeted 7 pass; full suite/verify named in
closeout. 来源：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
X3。owner：`cockpit`（client Brief）。

---
status: 已落修
opened: 2026-11-12
severity: P1
fix: session-binding-ownership
---

# Bug: 绑定路径可把已属于别的 session 的 run 抢走

## 症状

同一个 project workspace 里只有一个 run、且该 run 已经记录
`state.session_id = session-A` 时，第二个 session B 仍然可以把 run 抢走：

- 新建 session B 的 `session/created` / `session/event` 会经
  `installSessionLink` → `resolveRunForSession`（单 run 回落）→ `attachSession`，
  把 `state.session_id` 从 A 改成 B；
- 直接 `POST /bizsim/session/enter` 传 B 的 id 与该 run，也返回 200 并绑定；
- `bsim session <run> --id session-B` 同样覆盖。

结果是 trace gate、publish receipt、继续对话都跟到 B，A 的绑定被静默替换。
规范明确写「A run created by another session SHALL NOT be bound」
（[cockpit spec:409](../../openspec/specs/cockpit/spec.md#L409)），D119 也把
creating session 作为唯一 driver；这条路径没有任何 owner 检查。

## 根因

- [`attachSession`](../../packages/bizsim-pack/src/lib/trace.mjs#L60) 只校验
  session log 的 workspace / workingDirectory，然后无条件
  `draft.session_id = sessionId`；不看当前 `state.session_id`。
- [`enterSession`](../../packages/bizsim-pack/src/host/workspace.mjs#L107) 只校验
  `runInsideWorkspace`，从不读 run 的 `state.json`，所以任何 live session 都能
  绑任何同 workspace 的 run。
- [`installSessionLink`](../../packages/bizsim-pack/src/host/session-link.mjs#L38)
  用 `resolveRunForSession` 的单 run 回落找到 run，再走 `attachSession`；它没有
  「这个 run 已有别的 session」的判据。
- 客户端 `Brief` 的绑定 predicate 本身是按 `state.session_id` 匹配的，但 host
  的自动链接 / route 绕过了这个 predicate。

## 复现

```sh
# 1) host 自动链接抢走（runtime/tmp/explore/round2-session-link.mjs）
node runtime/tmp/explore/round2-session-link.mjs
# => {"before":"session-owner-0001","after":"session-second-0002","stolen":true}

# 2) /bizsim/session/enter 抢走（runtime/tmp/explore/round2-enter-session.mjs）
node runtime/tmp/explore/round2-enter-session.mjs
# => {"result":{"run":".../case-lead"},"bound":[".../case-lead"]}
```

两个脚本都只用了临时目录与真实 run bundle；第一个走 host 的
`session/created` + `session/event`，第二个直接调用 `enterSession`。

## 修好判据

- `attachSession`：若 `state.session_id` 已存在且不等于请求的 session id，拒绝并给出
  「already linked to <id>」；同 id 保持幂等。`bsim session` 也走这条 guard。
- `enterSession`：绑定前 `readState(run)`，若已有不同 `session_id` 返回可读错误
  （4xx），不调用 `workingDirectory.set`。
- `installSessionLink`：单 run 但已属别的 session 时只 warning、不调用
  `attachSession`；客户端仍只绑 `state.session_id` 等于自己的 run。
- 测试：host 自动链接、`enterSession`、CLI `bsim session` 三条负例；同 session
  重复绑定仍幂等；不同 workspace 的既有拒绝不变。
- 证据：抢走前后 `state.session_id` 不变；`pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: none` — 本轮只发现，不修。来源：
[`2026-11-12-exploratory-run-settings`](../issues/2026-11-12-exploratory-run-settings.md)
R2-X3。owner：`run-protocol` + host session link。

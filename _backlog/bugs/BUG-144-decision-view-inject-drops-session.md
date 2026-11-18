---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
---

# BUG-144: the conversation view injection drops sessionId and reads the workspace as a run

## 症状

`conversation.view` 的 `inject(sessionId)` 返回 `{cwd, t, locale}`，**没有
`sessionId`**。`DecisionView` 用 `cwdKey(props, cwd)`；`props.sessionId` 是
undefined，key 退化成 workspace 路径，projection 请求变成
`/bizsim/projection?run=<workspace>`。一个 workspace 有 2 个 run 时，这个请求
命中 `runFrom` 的 multiple-runs 分支，返回 `404 not-a-run`；主对话视图看不到
会话已经绑定的 run。单 run workspace 靠“single run”侥幸能工作，所以测试容易绿。

## 根因

[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) 的
`inject: function (sessionId) { ... return { cwd: summary ? summary.cwd : undefined, t: t, locale: localeId }; }`
没有把收到的 `sessionId` 放进 props；
[brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs) 的
`DecisionView` 依赖 `props.sessionId` 走 `session:<id>` key 和 `FinalLink`。
owner：`packages/bizsim-pack/src/client/registration.mjs` +
`surfaces/brief.mjs`。boundary：真正的单 run、run-set、no-case 分支不变；
多 run workspace + 已绑定 session 必须用 `session:<id>`。证伪：inject 返回
sessionId 或 DecisionView 在多 run workspace 下仍显示绑定 run，这个观察就不成立。

## 复现

静态：`view.inject('session-1')` 的返回对象没有 `sessionId` 键
（`tests/contracts/cockpit-client.spec.mjs` 的
`the client registers one Decision view and its session-local injection` 只断言
`cwd`/`t`）。运行时：把 inject 的 props 直接挂到 `DecisionView`，fake fetch 记录
URL；key 是 workspace，URL 是 `?run=<workspace>`，不是 `?session=session-1`。
多 run 的 projection 结果见 R38 的 multiple-runs 404 观察
的 404 形状（已归档）。

## 本该红的检查

cockpit 的 “one conversation.view entry ... session-local injection”
（`openspec/specs/cockpit/spec.md`）与 session-bound projection。现有测试只
断言 inject 有 cwd/t，没有断言 sessionId；多 run 的 Cases 测试也没有挂
conversation.view。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-140（the projection renders the latest fact for its session）
- 同组: BUG-140-projection-stale-data-after-no-run（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the conversation view injection carries the session id`
  同时断言 `DecisionView` 的 projection URL 用 `session:<id>`，并保持单 run、
  run-set、no-case 的现有分支。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/registration.mjs` +
`packages/bizsim-pack/src/client/surfaces/brief.mjs`。同类位置：
[BUG-140](BUG-140-projection-stale-data-after-no-run.md) 的 projection key/no-run
也是同一条 session→run 解析链。

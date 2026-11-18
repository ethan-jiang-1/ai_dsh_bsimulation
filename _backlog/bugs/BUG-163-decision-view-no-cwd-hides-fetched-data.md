---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
---

# BUG-163: the decision view shows no-workspace over a valid session projection

## 症状

打开一个刚创建的 session 的 Decision 对话视图时，`sessions.list` 的 snapshot
还没有这个 session 的 summary，`registration.inject` 返回 `cwd: undefined`。
`DecisionView` 仍然用 `session:<id>` 发了一次 projection 并拿到有效数据，但
`if (!cwd)` 先渲染 “没有工作区”，永远不显示 call/crux/ask；Brief tab 通过
reactive `useSessions` selector 能恢复，两个 surface 对同一 store 不一致。

## 根因

[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) 的
`inject` 只从 one-shot `sessions.list.getSnapshot()` 取 cwd；
[brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs) 的
`DecisionView` 在 `if (!cwd)` 分支先于 `view.data`。owner：
`packages/bizsim-pack/src/client/surfaces/brief.mjs` +
`registration.mjs`。boundary：真正的 no-session/no-cwd 仍显示 no workspace；有
sessionId + 有效 projection 时要渲染数据（或不要发请求）；host 是否 re-inject
cwd 是未验证的外部条件。证伪：inject cwd undefined 时 DecisionView 渲染出
run id/call，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs` 的 P7：
inject cwd undefined；projectionFetches=1（`/bizsim/projection?session=session-x`）；
tree text “没有工作区”；hasRunId=false。

## 本该红的检查

cockpit 的 “one conversation.view … Both surfaces SHALL render the same call,
crux, and ask; one refresh SHALL update both; no second fetch”
（`openspec/specs/cockpit/spec.md`）。现有
[cockpit-client.spec.mjs](../../tests/contracts/cockpit-client.spec.mjs) 只断言
`inject('session-1').cwd === '/tmp/case'`（预填 byId），没有测 summary 缺失。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-140（the projection renders the latest fact for its session）
- 同组: BUG-140-projection-stale-data-after-no-run（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the decision view renders a session projection when inject cwd is absent`
  同时保持真正 no-session、预填 cwd、run-set/no-case 分支。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/surfaces/brief.mjs` +
`registration.mjs`。同类位置：
[BUG-144](BUG-144-decision-view-inject-drops-session.md) 的 inject 丢
sessionId。

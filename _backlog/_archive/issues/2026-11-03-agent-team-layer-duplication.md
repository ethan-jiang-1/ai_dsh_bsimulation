---
status: 已结
opened: 2026-11-03
type: Task
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: 0-change 决策：本 pack 拥有两行、官方 bundle 互斥；setup/doctor/start 共用 agentTeamOwnerConflict 拒绝；67 §4.6 写清不可互换的原因与三条路径，D100 记录选择与放弃项
---

# Issue: Decide how the pack and the official agent-team-profile coexist

## 问题与期望结果

同一个 profile 里同时装 `dsh-bizsim-pack` 与官方
`@deepseek-ai/dsh-experimental-agent-team-profile` 时，两层都会插
`agent-team` / `tool-agent-team` 行，而两层**不可互换**：官方层还会
`disabled: true` 掉 `tool-subagent*`，我们的 preset 声明了它来够 panelist / validator。

期望：一个确定的 owner，且同装不会产生一个"半配置"的运行时。

## 当前情况

- `bsim setup` / `doctor` / `start` 共用同一判据 `env.mjs:agentTeamOwnerConflict`，任一路径都拒绝。
  实测：隔离 home 里 `dsh plugin add link:` 两个 bundle 后，`bsim doctor` 立刻 `FAIL one-of-two`。
- 唯一钩不到的是 host 自己的安装时刻；那条路只能在下一次启动时拒绝。
- `--dump-config` 按层输出，判定不了"同 id 折叠还是双实例"；要一次真实 boot 读 loader 的 entry 表。

## 方案与取舍

- **依赖官方 bundle**（否）：安装从一条 tarball 变成两步，且失去 `tool-subagent` 这个工具面——
  而它正是 panelist / validator 的调用方式。
- **条件让位**（否）：需要 patch 层里的运行期条件，既不可见也不可验证；`!!js` 的可见性未证。
- **本 pack 拥有这两行，并在所有我们能控制的路径上拒绝同装**（选定）：单一 owner、行为确定，
  代价是 Plugins 页直装的那一刻无法拦截，只能在下一次启动拒绝。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 这是一条所有权决策，落地物是 67 §4.6 的一段与 D100，没有可观察行为改变
- not_split_because: 决策与其记录是同一件事
- landing_order: none

## 验收标准

- 67 §4.6 写明 owner、两层为何不可互换、以及三条拒绝路径；
- `docs/decisions.md` 有 D100，一行讲清选择与放弃项；
- `setup`/`doctor`/`start` 仍共用同一判据（已有的 `start` 测试覆盖）。

## 落地关联

- change: none (decision: recorded as D100, with the ownership and its blast radius in the conformance guide)

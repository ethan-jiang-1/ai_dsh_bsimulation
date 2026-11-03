---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: Decide how the pack and the official agent-team-profile coexist

## 问题与期望结果

同一个 profile 里同时装 `dsh-bizsim-pack` 和官方
`@deepseek-ai/dsh-experimental-agent-team-profile` 时，两层都会插
`agent-team` / `tool-agent-team` 行。期望：要么只有一个 owner，要么同时装时行为
明确、可预测，并且不出现两个同 id 的运行实例。

## 当前情况

- 我们的 [cordis.patch.yml](../../packages/bizsim-pack/cordis.patch.yml) 插两行；
  官方的 [agent-team-profile/cordis.patch.yml](../../vendor/dsh/packages/experimental/agent-team-profile/cordis.patch.yml)
  插同名两行，另外还 `disabled: true` 了 `tool-subagent*` 并加了一行 UI。
- 两层不覆盖：`applyEntryPatches` 的 `insert` 不带 id 时只是 push
  （[include/src/index.ts](../../vendor/dsh/vendor/include/src/index.ts)），
  `entryMap` 的 last-wins 只影响"后续 patch 定位哪一行"，两行都留在 entry 列表里。
  所以同装 = 两个同 id 实例，不是"无害冗余"。
- 我们已经有的守卫：`bsim setup`/`doctor` 的 `one-of-two` 检查只覆盖 **经 bsim 的**
  安装路径；在 Plugins 页直接装两个 bundle、然后 `dsh --profile` 启动的路径不经过我们。

## 未决问题

1. 我们的两行是否应该退成"依赖官方 bundle"？
2. 还是保留自己的行，并在官方 bundle 已经开始时用 `disabled: !!js` 让位？
   （需要先确认 `!!js` 上下文里能否看到已启动的 bundle 列表。）
3. 还是维持现状，只把规则写进 67/68，并在 `bsim start` 也做 `one-of-two` 预检？

## 下一步

等 owner 选一条（这是产品组合语义，不是实现细节）。选定后走一个 change：
要么删两行 + 改依赖，要么加条件禁用 + 测试，要么加 start 预检 + 文档。

## 方案与取舍

- **依赖官方 bundle**：最干净，host 只有一个 owner；代价是用户必须多装一个包，
  而且官方 bundle 会关掉 plain subagent（我们的 Lead 目前保留它）。
- **条件让位**：两全，但引入一个运行期条件，且 `!!js` 的可见性未验证。
- **只做预检 + 文档**：改动最小，但 Plugins 页直装的路径仍然会撞。

## Change map

- change_count: pending
- changes: none
- carried_by: none
- why_this_many: the capability boundary is open until the owner picks an option; pending is the honest count
- not_split_because: both options land in the same bundle composition, so they cannot be split until the choice exists
- landing_order: none

## 验收标准

- 两道门（bsim 路径与非 bsim 路径）要么都拒绝，要么都产生一个确定的结果。
- 一个测试证明同装不会产生两个 `agent-team` 实例，或证明我们明确拒绝同装。
- 67/68 写明 owner 与选择理由。

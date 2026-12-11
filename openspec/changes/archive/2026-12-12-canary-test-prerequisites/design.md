# Design

## Context

- Owner：`keyless` job 的步骤序列与 `tests/checks/README.md` 地图。
- 插件平面：确定性软件平面。
- Checked rejected: R-001（`platform`）—— 不编辑 `vendor/dsh`。

## Goals / Non-Goals

- Goal: job 显式提供它要跑的用例所需的依赖。
- Non-Goal: 改覆盖率门槛或 job 的阻塞语义。

## Decisions

**1. 在 job 里装 pinned `dsh`，而不是让用例跳过。**
用例断言的是「陈旧的 profile / 非 web profile 被拒绝」，缺 `dsh` 时它们以 `dsh not found` 失败——
那是环境错误伪装成行为错误。装宿主二进制用的是同一份 `dsh-page` job 已采用的版本，保持单一来源。

**2. 给 runner 一个 committer identity。**
`prove-red` 的实验模型是「在一次性 worktree 里提交并回放反向补丁」；没有身份时提交失败，输出为空，
断言看到的是空字符串。身份用占位值，不影响任何产物。

**3. 地图行与守卫。**
`tests/checks/` 的分组地图是手写清单，新增 suite 必须登记；守卫把「job 必须装 dsh 并配身份」写成断言。

## Alternatives

- 用例里 `process.env.DSH_BIN` 兜底：会让用例依赖本地约定，且掩盖 job 的缺失。
- 跳过这些用例：等于放弃它们的证据面。
- Promote to openspec/rejected/: no (repo-local CI environment, no product contract owner)

## Risks / Trade-offs

- 全局安装 `dsh` 增加约 30 秒 CI 时间。
- 守卫是文本断言：若 job 改用 composite action，需同步更新。

## Migration Plan

none

## Open Questions

none

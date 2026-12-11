# Design

## Context

- Owner：`checks/release/windows-canary.ts` 的两处 `execFileSync(dsh, …)`。
- 插件平面：确定性软件平面（CI 探针），不触碰 model-visible agent 平面。
- Checked rejected: R-001（`platform`）—— 不编辑 `vendor/dsh`；本 change 只改仓库自己的探针。

## Goals / Non-Goals

- Goal: Windows 上能真正跑完 canary 的三个断言。
- Non-Goal: 让 macOS/Linux 也执行该 canary；改 job 的阻塞语义。

## Decisions

**1. 用 `process.execPath` 启动脚本，而不是给 `.mjs` 找可执行关联。**
`execFileSync(process.execPath, [script, ...args])` 在所有平台一致；而给 Windows 注册 `.mjs` 关联属于改机器，
不是仓库能给的东西。同一文件里的 `run()` 早就是这么调 `cli.mjs` 的——本 change 只是让两处 `dsh` 调用与它一致。

**2. 守卫做源码级断言。**
该缺陷只在 win32 暴露，而 `checks/release/windows-canary.ts` 在其它平台直接 SKIP，行为测试看不见它。
源码断言（不得 `execFileSync(dsh, …)`，必须 `execFileSync(process.execPath, [dsh, …])`）是能红的唯一确定面。

## Alternatives

- 在 Windows job 里注册 `.mjs` 关联：改 runner 机器状态，不可移植，且掩盖问题。
- 让 canary 生成 `.cmd`/`.bat`：等于绕开同一约束，且丢失对真实 `.mjs` 入口的覆盖。
- Promote to openspec/rejected/: no (repo-local probe startup, no product contract owner)

## Risks / Trade-offs

- 守卫是文本匹配：若 spawn 被重构为别的 API（如 `spawn`），守卫需同步更新。
- 真实 Windows 行为仍只能由 `windows-latest` 证明；本 change 提供的是「不再必然失败」的确定性修复。

## Migration Plan

none

## Open Questions

none

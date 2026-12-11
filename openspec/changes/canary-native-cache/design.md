# Design

## Context

- Owner：`.github/workflows/release-canary.yml` 三处 `actions/cache` 的 `path` / `key`。
- 插件平面：确定性软件平面（CI 缓存），不触碰 agent 平面。
- Checked rejected: R-001（`platform`）—— 不编辑 `vendor/dsh`；只改仓库的缓存配置。

## Goals / Non-Goals

- Goal: 缓存命中时，vendored 宿主仍然可用（`system.node` 存在）。
- Non-Goal: 缩短 CI 首次构建时间；改 job 的阻塞语义。

## Decisions

**1. 把 `packages/*/bin` 加进缓存，而不是强制每次构建。**
`native/system/.gitignore` 忽略了 `packages/*/bin/`，所以它不是 checkout 的一部分，只能来自构建。
缓存存在的意义就是跳过构建，那么它必须包含构建的最小子集——缺了 addon 就等于「缓存了一个不能跑的树」。

**2. 缓存键升版到 v2。**
只改 `path` 不改 `key`，旧缓存仍然会被服务（Actions 按 key 命中，与 path 无关），缺陷会继续被命中。

**3. 守卫断言「三处都带路径 + 键带版本」。**
与本仓库既有的 `canary-job-prerequisites` 同一手法：文本级断言，能在本机红。

## Alternatives

- 去掉 `if: cache-hit != 'true'`：每次构建，牺牲 CI 时间且不解决缓存内容错误。
- 缓存整个 `vendor/dsh`：体积过大且包含无关产物。
- Promote to openspec/rejected/: no (repo-local CI cache, no product contract owner)

## Risks / Trade-offs

- 缓存体积增加（约一个 addon 二进制，几十 KB）。
- 若上游把 addon 产物挪到别的目录，守卫需要同步更新（已写明于测试注释）。

## Migration Plan

none

## Open Questions

none

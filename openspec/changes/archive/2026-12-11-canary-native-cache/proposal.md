# Proposal: canary-native-cache

## Why

`keyless` 在 CI 上稳定出现 22 个失败、覆盖率跌到 8.52%–14.55%，而同一 commit 本地 node 24 的
`pnpm test` 是 284 files / 2673 cases 全绿。根因是 vendored 构建缓存：路径列表里没有
`vendor/dsh/native/system/packages/*/bin`（被 gitignore 的构建产物），缓存命中时构建被跳过，
`system.node` 从未落地，所有启动 vendored 宿主的用例连锁失败。

## 可观察断言

- 入口: `release-canary` 的 `keyless` job。
- 看到: `keyless` 的 `Cannot find module …/system.node` 消失，失败数从 22 降到 7（run 48718939629）；剩余 7 条与覆盖率门槛由 BUG-719 承载，本 change 不声称 `keyless` 已绿。
- 反例: 把缓存路径里的 `packages/*/bin` 去掉，`tests/checks/release/canary-job-prerequisites.test.ts` 的
  `BUG-718` 用例必须变红（已实测）。

## What Changes

- 三个 vendored-build 缓存的路径都补上 `vendor/dsh/native/system/packages/*/bin`。
- 缓存键升到 `vendor-build-v2-`，避免旧缓存继续命中（路径变了但键没变时旧缓存仍会被服务）。
- 守卫新增一条：三处缓存各带该路径，且键带版本号。
- 明确不做：不改 `continue-on-error`；不改产品代码；不碰 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` —— 纯 CI 缓存配置。

## Impact

- Owner files: `.github/workflows/release-canary.yml`、`tests/checks/release/canary-job-prerequisites.test.ts`、
  `checks/test/suite-census.json`。
- Compatibility: 只影响 CI 缓存内容与键；本地不受影响。
- Acceptance: 守卫先红后绿；远端 run 上 addon 报错消失、失败 22→7。

## Decomposition

- source_issue: `BUG-718-canary-keyless-ci-only-suite-failures`
- change_count: 1
- this_change: canary-native-cache
- carried_issues: none
- why_this_many: 一个缓存路径缺口，一个 diff。
- not_split_because: 路径、键与守卫是同一条规则的三面。
- landing_order: 1/1

## Change Focus

- primary owner: `.github/workflows/release-canary.yml`（`vendor-build` 缓存的 `path` 与 `key`）
- seam: gate
- bounded question: 缓存命中时，「跳过构建」是否仍然留下一个可运行的 vendored 宿主？
- adjacent contracts: `docs/engineering/dev-loop.md`（push 层证明的组成）
- evidence seam: `tests/checks/release/canary-job-prerequisites.test.ts` + `keyless` 的远端运行
- not in scope: 缓存之外的构建问题；`continue-on-error` 语义
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: 本 change 目录（CI 缓存配置无对应 spec requirement）
- discovery entry: `AGENTS.md` → Commands；缺陷卡 `BUG-718`
- earliest capture layer: `checks` lane 的 `canary-job-prerequisites.test.ts`

# Proposal: canary-test-prerequisites

## Why

BUG-718 修好原生 addon 后，`keyless` 的失败从 22 降到 7。剩余 7 条不是产品缺陷，而是 CI 环境缺少两个未声明的依赖，
外加一处我自己漏掉的目录地图：5 条 CLI/setup 用例因 PATH 上没有 `dsh` 而报 `dsh not found`；
`prove-red` 因 runner 没有 committer identity 而在一次性 worktree 里提交失败；1 条是我新增 suite 没进地图。

## 可观察断言

- 入口: `release-canary` 的 `keyless` job。
- 看到: 上述 7 条用例转绿，`keyless` 的失败数从 7 降到 0（或仅剩与覆盖率门槛相关的部分）。
- 反例: 去掉 `keyless` 的 dsh 安装或 git 身份步骤，`tests/checks/release/canary-job-prerequisites.test.ts` 的
  `BUG-719` 用例必须变红。

## What Changes

- `keyless`：安装 pinned `dsh`（与 `dsh-page` 同版本）与设置 git committer identity。
- `tests/checks/README.md`：补 `windows-canary-spawn` 地图行。
- 守卫新增一条：`keyless` 必须装宿主二进制并配置身份。
- 明确不做：不改产品代码；不改覆盖率门槛；不碰 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` —— 纯 CI 环境与测试地图。

## Impact

- Owner files: `.github/workflows/release-canary.yml`、`tests/checks/README.md`、
  `tests/checks/release/canary-job-prerequisites.test.ts`、`checks/test/suite-census.json`。
- Compatibility: 只影响 CI 环境准备与一条地图行。
- Acceptance: 守卫先红后绿；7 条用例在远端转绿。

## Decomposition

- source_issue: `BUG-719-keyless-remaining-7-failures`
- change_count: 1
- this_change: canary-test-prerequisites
- carried_issues: none
- why_this_many: 一个「job 必须提供用例依赖」的契约，一个 diff。
- not_split_because: dsh、身份、地图是同一件事的三个前置。
- landing_order: 1/1

## Change Focus

- primary owner: `.github/workflows/release-canary.yml`（`keyless` 的环境准备）
- seam: gate
- bounded question: job 里跑的用例，其依赖是否都在这台机器上被显式提供？
- adjacent contracts: `docs/engineering/testing.md`（lane 与依赖）
- evidence seam: `tests/checks/release/canary-job-prerequisites.test.ts` + `keyless` 远端运行
- not in scope: 覆盖率门槛本身
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: 本 change 目录（CI 环境准备无对应 spec requirement）
- discovery entry: `AGENTS.md` → Commands；缺陷卡 `BUG-719`
- earliest capture layer: `checks` lane 的 `canary-job-prerequisites.test.ts`

# Proposal: cross-shell-onboarding-and-inner-loop

## Why

十三维接手评估发现开发入口、单车道测试内环、CI 烟测触发与工程文档表面存在 5 类摩擦与盲区（源单：[`2026-11-28-cross-shell-onboarding-and-inner-loop`](../../../_backlog/issues/2026-11-28-cross-shell-onboarding-and-inner-loop.md)）：
1. macOS 默认交互 shell 为 `zsh`，而 `tools/dev/env.sh` 使用顶层 `set -u` 与 `${BASH_SOURCE[0]}` 导致 `source` 立即报错中断且污染父 shell；全仓 11+ 处文档、`tools/dev/gui.sh`、CI 与 `fresh-start.test.mjs` 强绑 bashism `$(type -P dsh)`，在 `zsh` 下把 `DSH_BIN` 置空导致无 `vendor` Web 构建的 clean clone 在 `pack-install` 门禁直接失败；`AGENTS.md` 首屏亦未标出首次运行 `pnpm test` / `test:spec` 所需的 `vendor-build` 前置。
2. `checks/test/run.mjs` 在 `--lane spec` 等单车道内环迭代时也强制阻断 `suite-census.json` 差异，增加了本地 TDD 写红灯用例的机械摩擦。
3. 本仓采用直推 `master` 工作流，但 `.github/workflows/release-canary.yml` 将 `dom-smoke` 限制在 `pull_request || workflow_dispatch`，且未接入 `pnpm test:mutants`。
4. `docs/engineering/testing.md` 硬编码已漂移的字节数与变异体数量；`docs/reference/surface-redirects.md` 与 `checks/gates/surface.mjs` 残留 5 条冻结归档零引用的重定向行，`docs/reference/decisions.md` 超出 `15,360 B` 软目标，产生 6 条常驻 `pnpm verify` 告警。
5. `vendor/MANIFEST.json` 与 `checks/gates/vendor.mjs` 缺少对 `vendor/dsh/docs/upgrade-guide/` 的完整性核对。

## 可观察断言

- 入口: `zsh -uc 'source tools/dev/env.sh && printf "%s" "$DSH_HOME"'`、`pnpm verify:fast`、`node checks/test/run.mjs --lane spec`
- 看到: `zsh` 与 `bash` 均可零报错 `source tools/dev/env.sh` 且不向父 shell 遗留 `-u`；无 `DSH_BIN` 环境变量时 `profile-smoke.mjs` 与 `dsh-page.mjs` 自动从 `PATH` 解析已安装的 `dsh`；单 `--lane` 遇到新 `test()` 仅打印 `WARN` 并执行测试；`pnpm verify:fast` 0 错误、0 告警且校验 `vendor` 升级指南台账。
- 反例: 在 `vendor/MANIFEST.json` 移除任一 `reviewedUpgradeGuides` 条目跑 `pnpm verify:fast` 必红；在 `tools/dev/env.sh` 恢复裸 `${BASH_SOURCE[0]}` 跑 `tests/checks/dev/fresh-start.test.mjs` 的 `zsh -uc` 用例必红。

## What Changes

- 修复 `tools/dev/env.sh` 兼容 `bash` 与 `zsh`（移除污染父 shell 的 `set -u`，使用 `${BASH_SOURCE[0]:-${(%):-%x}}`），移除 `tools/dev/gui.sh` 中的 `type -P`。
- 在 `checks/release/smoke-run.mjs` 新增 `resolveInstalledDshBin()` 并在 `checks/release/profile-smoke.mjs`、`probes/e2e/dsh-page.mjs` 中启用 `PATH` 可执行 `dsh` 自动探测；全仓文档与 CI 移除 `$(type -P dsh)` bashism，`AGENTS.md` 首屏注明 `vendor-build` 前置。
- 调整 `checks/test/run.mjs`：单 `--lane` 运行将 `censusErrors` 降级为 `WARN` 输出，保留 `--all` 与 `--list` 的硬阻断。
- 更新 `.github/workflows/release-canary.yml`：`dom-smoke` 在 `push` 事件同样触发，`keyless`（`ubuntu-latest`）增加 `pnpm test:mutants`。
- 移除 `docs/engineering/testing.md` 硬编码字节数与 `seventeen`；清理 `surface-redirects.md` / `surface.mjs` 5 条无冻结引用行，压缩 `docs/reference/decisions.md` 至 `< 15,360 B` 软目标内，实现 `pnpm verify` 零常驻告警。
- 在 `vendor/MANIFEST.json` 登记 `reviewedUpgradeGuides` 并在 `checks/gates/vendor.mjs` 强制核对 `vendor/dsh/docs/upgrade-guide/` 目录集合；对齐 `docs/distribution/contract.md` 的 `rc.5` 基线说明。
- 明确不做：不修改 `packages/bizsim-pack/src/` 任何运行时代码、不修改 `vendor/dsh` 子模块、不改变产品命令 `bsim` 行为契约。

## Capabilities

### New Capabilities

- none: repository tooling, gates, CI workflow, and engineering documentation only (`skip_specs: true`)

### Modified Capabilities

- none: no runtime product capability under `openspec/specs/` changes behavior

## Impact

- Owner files: `tools/dev/env.sh`, `tools/dev/gui.sh`, `checks/release/smoke-run.mjs`, `checks/release/profile-smoke.mjs`, `probes/e2e/dsh-page.mjs`, `checks/test/run.mjs`, `checks/gates/surface.mjs`, `checks/gates/vendor.mjs`, `vendor/MANIFEST.json`, `.github/workflows/release-canary.yml`, `AGENTS.md`, `README.md`, `docs/engineering/testing.md`, `docs/reference/surface-redirects.md`, `docs/reference/decisions.md`
- Compatibility: 纯开发工具链、门禁与文档收敛；已发布或运行中的 BizSim case 与插件协议零变化。
- Acceptance: `pnpm verify:fast`（0 errors, 0 warnings）、`pnpm test:checks`、`zsh` + `bash` 子进程实测全绿。

## Decomposition

- source_issue: 2026-11-28-cross-shell-onboarding-and-inner-loop
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 全部改动均位于仓库级开发脚本、检查器、CI 与工程文档层，共享跨壳零猜测接手与零告警门禁目标，合并为 1 个 `skip_specs: true` change。
- not_split_because: `PATH` 自动解析、去 `type -P` 文档同步与 `fresh-start.test.mjs` 互为验证闭环，不可拆分。
- landing_order: 1/1

## Change Focus

- primary owner: `tools/dev/env.sh`, `checks/release/profile-smoke.mjs`, `checks/test/run.mjs`, `checks/gates/vendor.mjs`, `checks/gates/surface.mjs`
- seam: gate
- bounded question: 如何让 clean clone / 日常开发在 macOS `zsh` 与 Linux `bash` 下零猜测跑通入口与单车道内环，并消除 CI 盲区与门禁常驻告警噪声？
- adjacent contracts: `checks/gates/dev-isolation.mjs`, `checks/gates/ledger-routing.mjs`, `checks/gates/process.mjs`
- evidence seam: `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/test/suite-discovery.test.mjs`, `tests/checks/gates/surface.test.mjs`, `tests/checks/gates/framework.test.mjs`
- not in scope: `packages/bizsim-pack/src/` 客户端与宿主半场运行时改动（归后续独立契约波次）
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/dev-environment.md`, `docs/engineering/testing.md`, `vendor/MANIFEST.json`
- discovery entry: `AGENTS.md`, `pnpm verify`
- earliest capture layer: `tests/checks/dev/fresh-start.test.mjs` + `pnpm verify:fast`

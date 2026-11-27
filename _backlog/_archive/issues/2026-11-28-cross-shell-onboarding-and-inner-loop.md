---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:751649d8-07a3-4f4f-aa1b-96b188ca43a8
review_note: Reviewed Wave 1 cross-shell env.sh, PATH dsh auto-discovery, inner-loop census warning, CI smoke/mutants, vendor upgrade-guide gate, and zero-warning surface/ledger cleanup
---

# Issue: 跨壳开发入口、内环单车道体验、CI 烟测门禁与表面噪声收敛

## 问题与期望结果

十三维接手诊断暴露出开发入口、内环效率、CI 门禁覆盖与表面噪声上的 5 个工程缺口（涵盖维度 4 红项及维度 5/7/9/12 黄项）：

1. **macOS 默认 `zsh` 入口崩溃与 bashism 锁死（维度 4 红）**：`tools/dev/env.sh` 顶层 `set -u` 修改调用者交互 shell 选项，`${BASH_SOURCE[0]}` 在 `zsh` 下立即未定义报错退出；全仓 11+ 处文档、`tools/dev/gui.sh`、`.github/workflows/release-canary.yml` 与 `tests/checks/dev/fresh-start.test.mjs` 强绑 bashism `$(type -P dsh)`，在 `zsh` 下输出空串导致无 `vendor/dsh` Web 构建的 clean clone 跑 `verify` 直接红灯；`AGENTS.md` 首屏未标明首次跑 `pnpm test` / `test:spec` 的 `vendor-build` 前置。
2. **内环单车道 `suite-census` 强阻断高摩擦（维度 7 黄）**：`checks/test/run.mjs` 在 `--lane spec` 等单车道内环迭代时也对 `suite-census.json` 差异直接 `exit 2` 拒跑，迫使开发者每加一条临时 `test()` 都必须先刷新整仓 census。
3. **直推 `master` 工作流绕过 CI 的 `dom-smoke` 与 `mutants`（维度 9 黄）**：`.github/workflows/release-canary.yml` 将 `dom-smoke` 限制为 `pull_request || workflow_dispatch`，直推 `master` 从不触发真实无头浏览器 DOM 烟测，且 CI 未执行 `pnpm test:mutants`。
4. **文档硬编码计数过期与常驻门禁告警噪声（维度 5 黄）**：`docs/engineering/testing.md` 硬编码已过期的字节数（`16,685 B` / `28,041 B`）与 `seventeen` 变异体（真值 42）；`docs/reference/surface-redirects.md` 与 `checks/gates/surface.mjs` 保留 5 条冻结层零引用的死重定向行，`docs/reference/decisions.md` 超出 `15,360 B` 软目标，导致每次 `pnpm verify` 常驻输出 6 条告警。
5. **上游 `upgrade-guide` 漂移无自动守卫与 `rc.3` 残文（维度 12 黄）**：`vendor/MANIFEST.json` 与 `checks/gates/vendor.mjs` 未对账 `vendor/dsh/docs/upgrade-guide/` 目录集合；`docs/distribution/contract.md` 仍混写旧版核验说明而缺少上游升级指南对账机制。

**期望结果**：修复跨壳兼容与 Node 原生 `PATH` `dsh` 探测，清除全仓 `type -P` bashism；单车道内环将 census 降级为 `WARN` 而 `--all` 保持强阻断；CI `push` 跑通 `dom-smoke` 与 `test:mutants`；消除硬编码易变数字与全部 6 条常驻 `verify` 告警；补齐 `vendor` 升级指南门禁。

## 当前情况

- `zsh -c 'set -u; source tools/dev/env.sh'` 因 `BASH_SOURCE[0]: parameter not set` 退出 1；`zsh -c 'type -P dsh'` 因 `bad option: -P` 退出 1。
- `checks/test/run.mjs` 无条件在单 `--lane` 执行前因 `censusErrors` 退出 2。
- `runAllGates` 当前产生 5 条 `surface` 告警与 1 条 `ledger-routing` 字节软顶告警。

## 未决问题

无（全部属于开发工具链、门禁与工程文档收敛，不涉及 `packages/bizsim-pack/src/` 运行时行为变更）。

## 下一步

1. 通过 `cross-shell-onboarding-and-inner-loop`（`skip_specs: true`）一次性收敛跨壳脚本、Node `PATH` 自动回退、单车道 census 告警化、CI 配置、`vendor` 升级指南门禁与文档去噪。
2. 独立子代理完成 guarded seam（`checks/gates/`）审查后归档关闭。

## 方案与取舍

- **Node 进程内直查 `process.env.PATH` 替代子壳 `$(type -P dsh)`**：shell 函数不会进入子进程 `PATH`，由 `checks/release/smoke-run.mjs`（供 `profile-smoke.mjs`）与 `probes/e2e/dsh-page.mjs` 直接扫描 `PATH` 中的可执行文件 `dsh`（排除目录与仓内脚本），比教用户在 `bash`/`zsh` 间记不同命令更彻底，同时保留显式 `DSH_BIN` / `--dsh-bin` 覆盖能力。
- **`env.sh` 零副作用导出**：移除污染父 shell 的 `set -u`，用 `${BASH_SOURCE[0]:-${(%):-%x}}` 同时支持 `bash` 与 `zsh`（含 `zsh -u` 严格模式）。
- **单车道 `WARN` + 全量强阻断**：`checks/test/run.mjs` 在显式单 `--lane`（非 `--all`、非 `--list`）时打印 `WARN` 并继续运行测试；`pnpm test`（`--all`）、`pnpm test:coverage` 与 `--list` 仍硬阻断，兼顾内环 TDD 速度与提交前完整性。

## 验收标准

- **AC1（`bash`/`zsh` 双壳兼容与零 `type -P`）**：`zsh -uc 'source tools/dev/env.sh && printf "%s" "$DSH_HOME"'` 与 `bash -uc 'source tools/dev/env.sh && printf "%s" "$DSH_HOME"'` 均返回 `<repo>/runtime/harness-home` 且不向交互父 shell 注入 `-u`；全仓活载体零 `type -P` 残留；`AGENTS.md` 首屏注明 `vendor-build` 前置；`tests/checks/dev/fresh-start.test.mjs` 双壳与 PATH 回退回归通过。
- **AC2（内环单车道 census 降级告警）**：`checks/test/run.mjs --lane spec` 遇到未登记 `test()` 时输出 `WARN` 并继续执行单测，而 `--all` 与 `--list` 保持 exit `2` 强阻断；`tests/checks/test/suite-discovery.test.mjs` 新增回归测试通过。
- **AC3（CI 覆盖 `dom-smoke` 与 `mutants`）**：`.github/workflows/release-canary.yml` 在 `push` 事件运行 `dom-smoke`，并在 `keyless` 任务执行 `pnpm test:mutants` 且无 `type -P`。
- **AC4（零硬编码计数、零常驻 `verify` 告警与上游 `upgrade-guide` 门禁）**：`docs/engineering/testing.md` 移除写死字节数与 `seventeen`；`surface-redirects.md`、`surface.mjs` 与 `decisions.md` 收敛后 `pnpm verify:fast` 输出 **0 errors, 0 warnings**；`vendor/MANIFEST.json` 与 `checks/gates/vendor.mjs` 校验 `vendor/dsh/docs/upgrade-guide/` 目录全集并在 `tests/checks/gates/framework.test.mjs` 覆盖负例。

## Change map

- change_count: 1
- changes: cross-shell-onboarding-and-inner-loop
- why_this_many: 全部改动均位于开发脚本、仓库门禁、测试运行器、CI 与工程文档层（零 `packages/bizsim-pack/src/` 改动），同属仓库接手与内环治理闭环，合并为 1 个 `skip_specs: true` change 一次性收敛。
- not_split_because: 跨壳 `PATH` 探测、`fresh-start` 测试、CI 脚本与文档命令互为消费者，拆分会造成中间态引用不一致。
- landing_order: 1/1 (`cross-shell-onboarding-and-inner-loop`)

## 落地关联

- change: `cross-shell-onboarding-and-inner-loop` (archived 2026-11-28)
- AC1: `tests/checks/dev/fresh-start.test.mjs` :: `tools/dev/env.sh sources cleanly in bash and zsh without mutating caller set -u` & `resolveInstalledDshBin finds PATH dsh while skipping directories and checkout shims, and live docs carry no type -P bashism`
- AC2: `tests/checks/test/suite-discovery.test.mjs` :: `single-lane inner loop warns on suite-census drift without blocking, while --all and --list still fail exit 2`
- AC3: `.github/workflows/release-canary.yml` (`dom-smoke` on `push`, `pnpm test:mutants` in `keyless`, `pnpm test:page:dsh` without `type -P`)
- AC4: `tests/checks/gates/framework.test.mjs` :: `checkVendor fails when vendor/dsh/docs/upgrade-guide has an unreviewed release directory` + `pnpm verify:fast` (19/19 PASS, 0 warnings)

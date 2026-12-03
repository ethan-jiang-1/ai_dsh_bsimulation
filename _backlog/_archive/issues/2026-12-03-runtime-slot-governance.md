---
status: 已结
opened: 2026-12-03
type: Task
review: agent
reviewed: 2026-12-03
reviewer: subagent:cd1e80b1-7252-4ec7-8f8a-7e8cf5b770ad
review_note: Verified 113/113 tests, runtime:status/clean, and independent review PASS
---

# Issue: Runtime directory slot contract, static gate, and cleanup routine

## 问题与期望结果

`runtime/` 是本地开发期唯一受 gitignore 保护的工作与运行期目录，但此前仅在 `.gitignore` 与 `checks/gates/hygiene.mjs` 中禁止入库，对内部目录组织没有任何机器可检约束或生命周期工具。结果脚本（`probes/e2e/`、`tools/dev/`）、临时调试与探索会话各自在 `runtime/` 根下平铺新目录（如 `p3a-*`、`page-decision/`、`e2e-operator/`、`e2e-fixtures/`、`e2e-quality/`、`bh-a-*`、`fill/`、`proj/` 等），并把数百 MB 的 Chrome `user-data-dir` 直接写进证据输出目录 `runtime/e2e/`，导致目录结构无章法、清理时不敢删、也无标准清理命令。

期望结果：
1. [docs/engineering/repo-hygiene.md](../../docs/engineering/repo-hygiene.md) 的 `## Runtime slot registry` 成为 `runtime/` 顶层槽位的单一事实源（注册表），明确每个合法槽位的定位、归属（owner）、生命周期分类（`persistent`/`workspace`/`session`/`rolling`/`evidence`/`task`/`disposable`/`archive`）与保留/清理规则；`.gitignore` 彻底忽略整个 `runtime/`，不再在 `runtime/` 内追踪任何 `README.md` 或 `.gitkeep`。
2. 仓库内脚本（`tools/`、`probes/`、`checks/`、`package.json`）严格收敛到注册槽位：所有非默认 workspace 收拢至 `runtime/workspaces/`，Chrome 浏览器 profile 一律默认落盘到 `runtime/cache/chrome/`（且一次性截图探针自动清理临时 profile），一次性临时目录落盘到 `runtime/tmp/`。
3. `checks/gates/hygiene.mjs`（随 `pnpm verify` / `pnpm verify:fast` 运行）增加静态槽位检查：拒绝代码硬编码写入未注册的 `runtime/<slot>` 或把 Chrome profile 默认写回 `runtime/e2e/`，同时不扫描开发者本地 `runtime/` 磁盘以免误阻断 commit。
4. 提供标准的本地清理与盘点入口 `tools/dev/runtime-clean.mjs`（`pnpm runtime:status` / `pnpm runtime:clean`），默认 dry-run，显式 `--apply` 安全清理可再生缓存、过期 `tmp/`、超限 `logs/`，并支持对带权限锁目录先修复权限再删除，同时硬保护 `harness-home/`、`default-bsim-workspace/`、`workspaces/` 等持久数据。

## 当前情况

- 现有 `runtime/README.md` 已与现实脱节（仍列出已消失的 `live-closeout-20261025/`、`t004-20261026/` 等，缺少 `reports/`、`tmp/`、`logs/`、`explore/`、`evals/`、`gui.state`、`dev-permission-mode` 等真实写入点）。
- `probes/e2e/cockpit-shot.mjs` 每次运行在 `runtime/e2e/chrome-shot-*` 残留 Chrome profile；`probes/e2e/session.mjs` 与 `page-replay.mjs` 默认把 Chrome profile 放在 `runtime/e2e/` 下；`probes/e2e/dsh-page.mjs` 直接在 `runtime/p3a-*` 建临时目录。
- 除 `checks/verify/verify.mjs` 的 `pruneReports` 外，仓库没有任何 `runtime/` 清理工具；[docs/engineering/repo-hygiene.md](../../docs/engineering/repo-hygiene.md) 仅有一段人工清理说明。

## 未决问题

- 无未决契约分歧；不改变 `packages/bizsim-pack/` 运行时产品行为，属于工程治理、维护脚本与静态门禁收口（`skip_specs: true`）。

## 下一步

- [x] 推进 `runtime-slot-governance` OpenSpec change（将槽位注册表确立在 `docs/engineering/repo-hygiene.md` 并移除 `runtime/README.md` 追踪、收拢脚本路径、加入 `hygiene` 静态槽位门禁与 `tools/dev/runtime-clean.mjs`、补齐测试并更新 `suite-census.json`）。
- [ ] 待并行工作树中的 `packages/bizsim-pack/` 变更提交/清理后，执行 `git commit` 并运行 `pnpm openspec:archive runtime-slot-governance --skip-specs --issue 2026-12-03-runtime-slot-governance --close --review agent --reviewer subagent:cd1e80b1-7252-4ec7-8f8a-7e8cf5b770ad` 完成联合归档。

## 落地关联

- change: `runtime-slot-governance` (archived 2026-12-03)
- reviewer: `subagent:cd1e80b1-7252-4ec7-8f8a-7e8cf5b770ad` (PASS; verified nested `SingletonLock`, `cockpit-shot.mjs`, `--orphans` fail-closed, `hygiene.mjs` 4-column/boundary checks, and 113/113 tests)
- AC1: `docs/engineering/repo-hygiene.md#runtime-slot-registry`, `.gitignore`, `AGENTS.md`, `tests/checks/dev/gui-permission-mode.test.mjs`
- AC2: `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/session.mjs`, `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/decision-signedin.mjs`, `tools/dev/acceptance-setup.mjs`, `tools/evidence/surface.mjs`
- AC3: `checks/gates/hygiene.mjs`, `checks/gates/index.mjs`, `tests/checks/gates/repo-gates.test.mjs`
- AC4: `tools/dev/runtime-clean.mjs`, `package.json`, `tests/checks/dev/runtime-clean.test.mjs`, `pnpm runtime:status` / `pnpm runtime:clean -- --apply`

## 方案与取舍

- **渐进收口而非推倒重来**：保留高频核心路径（`harness-home/`、`default-bsim-workspace/`、`smoke-workspace/`、`dev-permission-mode`、`gui.state`、`gui.log`、`reports/`、`logs/`、`e2e/`、`evals/`、`explore/`、`tmp/`、`archive/`），避免打断既有测试和 `env.sh`/`gui.sh`；把可动且易扩散的 Chrome profile 统一迁至 `runtime/cache/chrome/`，把零散 workspace/fixture/quality 目录统一迁至 `runtime/workspaces/` 或 `runtime/tmp/`。
- **卡代码写端而非卡本地磁盘**：`checks/gates/hygiene.mjs` 在 `verify` 中静态扫描 `tools/`、`probes/`、`checks/`、`package.json` 的 `runtime/<slot>` 写入路径，确保“今后代码写对”；开发者本地磁盘上的历史野目录由 `pnpm runtime:status` 标出 `ORPHAN`、由 `pnpm runtime:clean` 按白名单安全清理，不在 `pre-commit` 上阻塞开发。

## 验收标准

- AC1: `docs/engineering/repo-hygiene.md`（`## Runtime slot registry`）声明完整的顶层槽位注册表（含 `Class`、`Owner`、`Retention`），`.gitignore` 彻底忽略 `runtime/`（取消 `runtime/README.md` 与 `.gitkeep` 例外），且 `AGENTS.md` 对齐该槽位模型与命令入口。
- AC2: `tools/`、`probes/`、`checks/`、`package.json` 中所有 `runtime/<slot>` 路径全部落在注册槽位内，且 `probes/e2e/*` 默认 Chrome profile 全部落到 `runtime/cache/chrome/`（`cockpit-shot.mjs` 退出时清理临时 profile）。
- AC3: `checks/gates/hygiene.mjs` 静态校验 `docs/engineering/repo-hygiene.md` 注册表及 `tools/`、`probes/`、`checks/`、`package.json` 的 `runtime/<slot>` 合规性（包含 `tests/checks/gates/repo-gates.test.mjs` 中的红灯负例）。
- AC4: `tools/dev/runtime-clean.mjs`（`pnpm runtime:status` / `pnpm runtime:clean`）落地并通过 `tests/checks/dev/runtime-clean.test.mjs` 验证（覆盖状态盘点、引用标注、dry-run 默认保护、安全清理 `cache/` + 过期 `tmp/` + 超限 `logs/`、锁权限目录删除、持久槽位硬保护及 `--strip-explore-homes`）。

## Change map
- change_count: 1
- changes: `runtime-slot-governance`
- carried_by: none
- why_this_many: single cohesive tooling + hygiene-gate + documentation governance change (`skip_specs: true`, no pack runtime behavior change).
- not_split_because: slot registry, producer path alignment, hygiene static gate, and cleanup tool share one slot contract and land together.
- landing_order: 1. runtime-slot-governance

## 落地关联

- change: `runtime-slot-governance` (proposed)

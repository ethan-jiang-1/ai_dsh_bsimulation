# Proposal: runtime-slot-governance

## Why

`runtime/` 是本地开发的隔离运行目录，此前仅有 `.gitignore` 与 `checks/gates/hygiene.mjs` 防止内容入库，内部目录既没有单一槽位注册表，也没有静态写入校验或清理工具。结果各类脚本与探索任务在 `runtime/` 根下自由新建平铺目录（如 `p3a-*`、`page-decision/`、`e2e-operator/`、`e2e-fixtures/`、`e2e-quality/`、`acceptance-workspace/`、`bh-a-*` 等），并将数百 MB 的 Chrome `user-data-dir` 混入证据输出目录 `runtime/e2e/`，导致清理无从下手、旧文档描述失效。

## 可观察断言

- 入口: `pnpm verify:fast`、`pnpm runtime:status`、`pnpm runtime:clean`
- 看到: `docs/engineering/repo-hygiene.md` 的 `## Runtime slot registry` 作为注册表完整声明 15 个合法顶层槽位及保留规则，`.gitignore` 彻底忽略 `runtime/`；`probes/e2e/*` 默认将 Chrome profile 写到 `runtime/cache/chrome/`、非默认 workspace 写到 `runtime/workspaces/`、临时目录写到 `runtime/tmp/`；`pnpm runtime:status` 准确盘点各槽位与引用关系；`pnpm runtime:clean -- --apply` 安全回收缓存/过期临时目录/超限日志并保留 `harness-home/` 与 `workspaces/`
- 反例: 在 `tools/`、`probes/`、`checks/` 或 `package.json` 中写入未注册的 `runtime/unregistered-dir`，或在 `probes/e2e/` 把 Chrome profile 默认写回 `runtime/e2e/`，或在 `runtime/` 下追踪文件，`checks/gates/hygiene.mjs` 必须红灯拦截（由 `tests/checks/gates/repo-gates.test.mjs` 固化）

## What Changes

- 将 `## Runtime slot registry` 确立在受追踪的 `docs/engineering/repo-hygiene.md` 中（定义 `Class`、`Owner`、`Retention` 三列契约），同时将 `.gitignore` 收敛为整体忽略 `runtime/`（取消 `runtime/README.md` 与 `.gitkeep` 例外）。
- 收拢仓库脚本的默认 `runtime/` 写入路径：
  - Chrome `user-data-dir` 默认迁至 `runtime/cache/chrome/`（`probes/e2e/session.mjs`、`page-replay.mjs`、`cockpit-shot.mjs`，且 `cockpit-shot.mjs` 退出时清理临时 profile）；
  - 非默认 workspace 与夹具迁至 `runtime/workspaces/`（`tools/dev/acceptance-setup.mjs`、`probes/e2e/journey.mjs`、`probes/e2e/decision-signedin.mjs`）；
  - 临时探测目录迁至 `runtime/tmp/`（`probes/e2e/dsh-page.mjs`、`probes/e2e/journey.mjs` 越界测试目标），`tools/evidence/surface.mjs` 文档示例统一至 `runtime/reports/surface/dev.json`。
- 扩展 `checks/gates/hygiene.mjs`：解析 `docs/engineering/repo-hygiene.md` 注册表并取消 `LOCAL_ALLOWED` 例外，静态检查 `tools/`、`probes/`、`checks/`、`package.json` 中的 `runtime/<slot>` 路径与 `probes/e2e/` Chrome profile 隔离规则；在 `tests/checks/gates/repo-gates.test.mjs` 与 `tests/checks/dev/gui-permission-mode.test.mjs` 补齐正反例测试。
- 新增 `tools/dev/runtime-clean.mjs`（暴露为 `pnpm runtime:status` 与 `pnpm runtime:clean`）及单元测试 `tests/checks/dev/runtime-clean.test.mjs`，提供引用感知盘点、默认 dry-run、权限自修复删除与持久槽位硬保护。
- 同步更新 `docs/engineering/repo-hygiene.md`、`AGENTS.md`、`tools/dev/README.md`、`probes/e2e/README.md`、`tests/checks/README.md` 与 `checks/test/suite-census.json`。
- 明确不做：不改变 `packages/bizsim-pack/` 运行时产品代码，也不在 `pre-commit` 上扫描开发者本地 `runtime/` 磁盘来阻断提交。

## Capabilities

### New Capabilities

- none: repository dev-environment hygiene, gate, and maintenance tooling are not a product capability

### Modified Capabilities

- none: no shipped pack behavior changes; `skip_specs: true` (tooling, gate, docs, and policy tests only)

## Impact

- Owner files: `.gitignore`, `docs/engineering/repo-hygiene.md`, `checks/gates/hygiene.mjs`, `checks/gates/index.mjs`, `tools/dev/runtime-clean.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/session.mjs`, `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/decision-signedin.mjs`, `tools/dev/acceptance-setup.mjs`, `tools/evidence/surface.mjs`, `package.json`, `AGENTS.md`, `tools/dev/README.md`, `probes/e2e/README.md`, `tests/checks/README.md`, `checks/test/suite-census.json`, `tests/checks/gates/repo-gates.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`, `tests/checks/dev/runtime-clean.test.mjs`
- Compatibility: dev-only tooling and local `runtime/` defaults; core `harness-home/`、`default-bsim-workspace/`、`gui.state`、`gui.log`、`dev-permission-mode`、`reports/`、`logs/`、`e2e/`、`evals/`、`explore/`、`tmp/`、`archive/` 路径保持兼容。
- Acceptance: `pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:checks` 与 `pnpm runtime:status` / `pnpm runtime:clean` 全部通过。

## Decomposition

- source_issue: `2026-12-03-runtime-slot-governance`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: single cohesive governance change binding the slot registry, producers, static hygiene gate, and cleanup tool.
- not_split_because: splitting registry, producer cleanup, and static gate across changes would leave the gate red mid-way.
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/hygiene.mjs`, `tools/dev/runtime-clean.mjs`, `docs/engineering/repo-hygiene.md`
- seam: gate
- bounded question: can `runtime/` top-level directory drift be prevented at the script-authoring seam while giving developers a safe, repeatable cleanup routine?
- adjacent contracts: `docs/engineering/repo-hygiene.md`, `docs/engineering/surfaces.md`, `checks/gates/dev-isolation.mjs`
- evidence seam: `tests/checks/gates/repo-gates.test.mjs` + `tests/checks/dev/runtime-clean.test.mjs` + live `pnpm runtime:status` / `pnpm runtime:clean`
- not in scope: `packages/bizsim-pack/` runtime code, blocking `pre-commit` on local untracked residue
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/hygiene.mjs`
- discovery entry: `docs/engineering/repo-hygiene.md`
- earliest capture layer: `tests/checks/gates/repo-gates.test.mjs`

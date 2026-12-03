# Design

## Context

- Current owners: `.gitignore` 与 `checks/gates/hygiene.mjs` 管 `runtime/` 不入库；`tools/dev/`、`probes/e2e/`、`probes/eval/`、`checks/` 各自写 `runtime/`；`docs/engineering/repo-hygiene.md` 仅有口头回收说明。
- Touched plane: repository maintenance / deterministic tooling & gates (`skip_specs: true`; does not touch `packages/bizsim-pack/` or `vendor/dsh/`).

## Goals / Non-Goals

- Goals:
  1. 以受追踪的 `docs/engineering/repo-hygiene.md`（`## Runtime slot registry`）作为 `runtime/` 顶层槽位表的单一事实源（`Class` / `Owner` / `Retention`），`.gitignore` 全量忽略 `runtime/`（无 tracked 例外）。
  2. 将可再生 Chrome 缓存（`cache/chrome/`）、非默认 workspace（`workspaces/`）与临时目录（`tmp/`）分离，避免缓存污染证据目录 `e2e/`。
  3. 用 `checks/gates/hygiene.mjs` 静态拦截代码侧新增未注册 `runtime/<slot>`，防止今后继续随手平铺。
  4. 用 `tools/dev/runtime-clean.mjs`（`pnpm runtime:status` / `pnpm runtime:clean`）提供引用感知盘点、默认 dry-run 与权限修复清理。
- Non-Goals:
  - 不在 `verify` 中扫描本地 `runtime/` 磁盘并阻断 `git commit`。
  - 不强行迁移已深耦合测试与用户习惯的 `harness-home/`、`default-bsim-workspace/`、`gui.state`、`gui.log`、`dev-permission-mode`。

## Decisions

1. **槽位白名单解析驱动**：`checks/gates/hygiene.mjs` 直接解析 `docs/engineering/repo-hygiene.md` 的槽位注册表（不放在可清空的 `runtime/` 内），而不是在门禁里硬编码第二份清单；缺表或空表 fail-closed（符合 CHARTER §3）。
2. **Chrome 缓存与证据分离**：所有 E2E 探针的默认 `--chrome-profile` 收拢到 `runtime/cache/chrome/`；`cockpit-shot.mjs` 在 `finally` 中回收临时 `profileDir`。
3. **默认 dry-run + 硬保护列表**：`runtime-clean.mjs` 默认仅预览，显式 `--apply` 才写盘；`harness-home`、`default-bsim-workspace`、`smoke-workspace`、`workspaces`、`dev-permission-mode`、`gui.state`、`archive` 与活 GUI 日志、带活 `SingletonLock` 的 Chrome profile 列入硬保护，不可被自动清理删除；清理测试锁权限目录前递归 `chmod u+rwX`。

## Alternatives

- **替代方案 A：把 `harness-home/`、`gui.state` 等全搬进 `runtime/state/`** — 改动波及 `env.sh`、`gui.sh`、`headless.sh`、`dev-isolation` 门禁与 `fresh-start.test.mjs`/`gui-permission-mode.test.mjs` 大量测试，迁移成本高且易破坏已有开发习惯；保留高频稳定根槽位、只收拢外围乱象收益比最优。
- **替代方案 B：在 `pnpm verify` 里禁止本地 `runtime/` 出现未注册目录** — 会把一次临时 debug 的遗留变成 `pre-commit` 阻塞，违背本地工作区自由度；应卡在“代码写端”而非“本地磁盘”。

## Risks / Trade-offs

- 代码中某些注释/文档示例若继续引用旧路径（如 `runtime/e2e-operator`），会导致静态扫描失败，因此在同一变更内同步清理全部受影响脚本与 README/手册引用。

## Migration Plan

- `pnpm runtime:clean -- --apply` 清理本机历史 Chrome profile 缓存、`tmp/` 残留与超限日志；对现有 `runtime/e2e-operator/`、`runtime/e2e-fixtures/` 迁入 `runtime/workspaces/`。

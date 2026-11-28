# Proposal: cockpit-pack-carrier-alignment

## Why

R2 统一 Cockpit 信息架构（右侧栏单 `BizSim Cockpit` 分段页 + 左侧栏 `Cases` 主从中心）与 D145 单一新会话入口落地后，仍有四处规范与 Pack 载体未对齐：`openspec/specs/cockpit/spec.md` 仍记录错误的 `bizsim-cases` ID 与不存在的 `createNewCase` 回退链、`packages/bizsim-pack/src/client/registration.mjs` 仍向 `Cases` 传入未消费的死属性 `onCreate`（将 `/bizsim/cases/new` 带入浏览器 bundle `client/client.js`）、`packages/bizsim-pack/README.md` 与 `tools/release/export-dist.mjs` 仍列出旧四标签装好标志、`packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `usage` 将可选参数 `--home` 写成必填。

## 可观察断言

- 入口: 浏览器加载 `packages/bizsim-pack/client/client.js`、终端执行 `bsim --help`、以及阅读 `packages/bizsim-pack/README.md` / `_dist/安装手册.md`
- 看到: 浏览器 bundle 注册 `dsh-bizsim-cases` 且彻底不含 `/bizsim/cases/new`、`onCreate` 或 `createNewCase`；`bsim --help` 显示 `bsim setup [--home <dir>]`；Pack README 与 `_dist/安装手册.md` 准确描述右侧栏 `BizSim Cockpit` 分段页、左侧栏 `Cases` 入口与会话内 `Decision` 视图
- 反例: 若在 `registration.mjs` 恢复 `onCreate: createNewCase`、关闭 `treeshake`、回退 `export-dist.mjs` 文案或在 `setup.mjs` 恢复 `--home <dir>` 必填写法，`tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/readme-facts.spec.mjs`、`tests/lib/cockpit/retired-entry-carrier.e2e.mjs` 与 `tests/cli/surface.e2e.mjs` 立即报红

## What Changes

- 修订 `openspec/specs/cockpit/spec.md` 中 `The cockpit has a cases home`（修正 `dsh-bizsim-cases` ID 与 `onNewSimulation` 真实回退链，移除 `createNewCase` 回退描述）及 `The cases home groups cases by what the manager must do`（`No cases` 场景改为 `New session` 入口）。
- 从 `packages/bizsim-pack/src/client/registration.mjs` 移除死属性 `onCreate`、`createNewCase` 导入与旧四标签注释，同步更新 `surfaces/actions.mjs` 注释，在 `tools/build/client.mjs` 开启 Rolldown `treeshake: true` 并重编 `packages/bizsim-pack/client/client.js`，使生产浏览器 bundle 彻底剔除 `/bizsim/cases/new` 与 `createNewCase`。
- 更新 `packages/bizsim-pack/README.md` 与 `tools/release/export-dist.mjs`（并重生成 `_dist/安装手册.md`）的装好标志为右侧栏统一 `BizSim Cockpit` 分段页 + 左侧栏 `Cases` + 会话内 `Decision` 视图，将 `retired-entry-carrier.e2e.mjs` 的中英文四标签与 `new-simulation` 扫描扩至全仓活跃载体，并在 `readme-facts.spec.mjs` 直接锁死 `export-dist.mjs` 与 `Decision` 视图文案。
- 将 `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `usage` 修正为 `bsim setup [--home <dir>] ...`。
- 明确不做：不删除主机侧 `POST /bizsim/cases/new` 路由或 `surfaces/actions.mjs` 的独立导出 `createNewCase`（契约允许保留供 CLI 与非 JSON 错误回退单测使用），不改动任何推演状态机或门禁谓词。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: 修正 `The cockpit has a cases home` 的 `dsh-bizsim-cases` 注册 ID 与 `onNewSimulation` 回退链契约，并将 `No cases` 场景对齐 `New session` 入口。

## Impact

- Owner files: `openspec/specs/cockpit/spec.md`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tools/build/client.mjs`, `tools/release/export-dist.mjs`, `_dist/安装手册.md`
- Compatibility: 纯契约与载体对齐，无状态 schema 或 CLI 行为破坏性变更（`--home` 原本即通过 `resolveHome` 支持省略）。
- Acceptance: `pnpm verify:fast`、`pnpm openspec:check`、`tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/readme-facts.spec.mjs`、`tests/lib/cockpit/retired-entry-carrier.e2e.mjs`、`tests/cli/surface.e2e.mjs` 全绿。

## Decomposition

- source_issue: `2026-11-28-cockpit-pack-carrier-alignment`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 客户端死属性移除、`cockpit` 规范修正与 Pack/CLI 外部载体对齐共享同一组契约断言，单变更闭环最清晰。
- not_split_because: 拆分客户端 bundle 清理与活跃载体门禁会导致中间态门禁互锁。
- landing_order: 1/1 `cockpit-pack-carrier-alignment`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.mjs`
- seam: ui
- bounded question: 如何让 `cockpit` 规范、浏览器客户端 bundle 与 Pack/CLI 外部说明完全对齐 R2 统一信息架构与 D145 单一入口？
- adjacent contracts: `cockpit`（`Client case actions fall back to HTTP status on non-JSON error responses`、`The client offers one entry: a new session plus a pasted BP`）、`deployment`（`Setup resolves the host home and validates data roots`）
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/readme-facts.spec.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `tests/cli/surface.e2e.mjs`
- not in scope: 主机侧 `/bizsim/cases/new` 路由处理器、`trace` 门禁逻辑、`_dist/` 重打包提交（在全部 Pack 变更落地后统一执行 `pnpm export-dist`）
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/registration.mjs`
- discovery entry: `openspec/specs/cockpit/spec.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`

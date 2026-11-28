# Design

## Context

D145 将 UI 唯一推演创建入口收敛为“新建会话 + 粘贴 BP”，R2 随后将四个独立右侧栏标签页重构为右侧栏单一 `BizSim Cockpit`（`Brief` / `Process` / `Run settings` 分段页）+ 左侧栏 `Cases`（`dsh-bizsim-cases`）主从面板。但代码与规范中遗留了四处同源尾项：
1. `openspec/specs/cockpit/spec.md` 仍写 `bizsim-cases`（少 `dsh-` 前缀）且声称 `onNewSimulation` 回退到 `createNewCase`。
2. `registration.mjs` 仍把 `onCreate: (input) => createNewCase(ctx, input)` 传给从不消费该属性的 `Cases` 组件，且 `tools/build/client.mjs` 关闭了 `treeshake`，导致 `/bizsim/cases/new` 与 `createNewCase` 一直驻留在浏览器端 `client/client.js` 中。
3. `packages/bizsim-pack/README.md`、`tools/release/export-dist.mjs` 与生成的 `_dist/安装手册.md` 仍向安装用户提示旧的四个右侧栏入口。
4. `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `usage` 将可选 `--home <dir>` 写成必选。

## Goals / Non-Goals

- **Goals**:
  - 让 `openspec/specs/cockpit/spec.md` 精确反映 `dsh-bizsim-cases` 注册 ID、`onNewSimulation` 三级回退链与 `New session` 空状态入口。
  - 从 `registration.mjs` 移除死属性 `onCreate`，在 `tools/build/client.mjs` 启用 `treeshake: true` 并重编 `client/client.js`，使发布的 UI bundle 彻底不含 `/bizsim/cases/new`、`onCreate` 与 `createNewCase`。
  - 同步 `packages/bizsim-pack/README.md`、`tools/release/export-dist.mjs`、`_dist/安装手册.md` 与 `setup.mjs` 用法签名，并将全仓活跃载体的中英文旧四标签列表与 `new-simulation` 文案纳入防回归扫描。
- **Non-Goals**:
  - 不删除 `surfaces/actions.mjs` 的模块级命名导出 `createNewCase`（保留供 `Client case actions fall back to HTTP status on non-JSON error responses` 契约单测直接导入）。
  - 不修改任何业务推演协议或门禁行为。

## Decisions

1. **移除 `registration.mjs` 中的 `onCreate` 绑定并在 `tools/build/client.mjs` 开启 `treeshake: true`**：测试辅助器 `tests/helpers/client-bundle.mjs` 直接从 ES 模块图导入内部符号而非从 `client.js` 反射，开启 `treeshake: true` 后所有 23 个 `#region` 与挂载组件完整保留，同时未被引用的 `createNewCase` 与 `/bizsim/cases/new` 被 Rolldown 干净剔除。
2. **全仓活跃载体防回归**：将 `retired-entry-carrier.e2e.mjs` 的 `four (right-sidebar|sidebar) tabs` 与 `new-simulation (screen|route|form|page)` 断言从 `docs/` + 根 `README.md` 扩展到全仓所有受跟踪活跃文件。

## Alternatives

- `none: 保留 registration.mjs 中的死属性会让已退役的 /bizsim/cases/new 请求继续驻留在生产客户端 bundle 中，与 D145 单入口契约相悖。`

## Risks / Trade-offs

- 修改 `packages/bizsim-pack/` 下文件会使打包树前进于 `checks/release/artifact-manifest.json` 记录的提交；在全部 Pack 变更落地后统一执行 `pnpm export-dist` 刷新 `_dist/安装手册.md` 与制品清单即可闭环。

## Migration Plan

- 无需数据迁移；构建 `pnpm build:client` 后直接生效。

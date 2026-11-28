---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:bf8f06c8-2740-4f7f-818b-b3a1aec4d1da
review_note: AC1: openspec/specs/cockpit/spec.md; AC2: packages/bizsim-pack/src/client/registration.mjs, tools/build/client.mjs, tests/contracts/cockpit-client.spec.mjs; AC3: packages/bizsim-pack/README.md, tools/release/export-dist.mjs, tests/lib/cockpit/retired-entry-carrier.e2e.mjs; AC4: packages/bizsim-pack/scripts/bsim/commands/setup.mjs, tests/cli/surface.e2e.mjs
---

# Issue: 对齐 Cockpit 规范、Pack 载体说明与客户端死属性

## 问题与期望结果

R2 统一信息架构（右侧栏单 `BizSim Cockpit` 分段页 + 左侧栏 `Cases` 主从中心）与 D145 单一新会话入口落地后，仍有四处规范/载体残余未同步：
1. `openspec/specs/cockpit/spec.md` 的 `The cockpit has a cases home` 仍写 `bizsim-cases`（真实常量为 `dsh-bizsim-cases`）并称 `onNewSimulation` 回退到 `createNewCase`（真实代码回退到 `ctx.sessions.create` + `openSession` / `chooseProject`），且 `The cases home groups cases by what the manager must do` 的 `No cases` 场景仍写 `new-simulation entry`。
2. `packages/bizsim-pack/src/client/registration.mjs` 仍向 `Cases` 传入未消费的 `onCreate` 死属性并保留 `four sidebar tabs` 旧注释（连带把 `createNewCase` 与 `/bizsim/cases/new` 打进浏览器 `client.js` bundle），`surfaces/actions.mjs` 顶部注释也仍引用旧入口。
3. `packages/bizsim-pack/README.md` 与 `tools/release/export-dist.mjs` 的装好标志仍将 `Cases` / `Run process` / `Run settings` 描述为独立右侧栏入口。
4. `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `usage` 将可选参数 `--home <dir>` 写成必填形式（实现通过 `resolveHome(flags)` 支持省略）。

期望在一个有界 `contract` 变更内完成规范、客户端 bundle、Pack README/手册模板与 CLI 用法签名的一致对齐，并用契约测试锁死。

## 当前情况

- `packages/bizsim-pack/src/client/constants.mjs` 定义 `CASES_ID = 'dsh-bizsim-cases'`，`surfaces/cases.mjs` 从不读取 `props.onCreate`。
- `packages/bizsim-pack/client/client.js` 因 `registration.mjs` 引用 `createNewCase` 而残留 `/bizsim/cases/new` 请求路径。
- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 第 114 行写 `--home <dir>` 而非 `[--home <dir>]`。

## 未决问题

- 无。

## 下一步

- 立项单变更 `cockpit-pack-carrier-alignment`，同步 `cockpit` delta spec、客户端注册模块与构建产物、Pack README/手册模板及 `setup` 用法签名。

## 方案与取舍

- 从 `registration.mjs` 移除未使用的 `onCreate` 属性与 `createNewCase` 导入，并在 `tools/build/client.mjs` 开启 Rolldown `treeshake: true` 后重编 `client/client.js`，使浏览器端 bundle 彻底剔除未引用的 `createNewCase` 与 `/bizsim/cases/new`（完全兑现 `cockpit` 规范“UI 不暴露该路由”）；同时保留 `surfaces/actions.mjs` 导出的 `createNewCase` 供既有非 JSON 错误回退单元测试直接调用。

## 验收标准

- AC1: `openspec/specs/cockpit/spec.md` 准确声明 `dsh-bizsim-cases` 注册 ID、`onNewSimulation` 的真实回退链（不含 `createNewCase`）以及空状态 `New session` 入口。
- AC2: `packages/bizsim-pack/src/client/registration.mjs` 移除死属性 `onCreate` 与旧注释，`tools/build/client.mjs` 开启 `treeshake: true` 并执行 `pnpm build:client` 后，`packages/bizsim-pack/client/client.js` 不再包含 `/bizsim/cases/new`、`onCreate` 或 `createNewCase`，由 `tests/contracts/cockpit-client.spec.mjs` 断言通过。
- AC3: `packages/bizsim-pack/README.md`、`tools/release/export-dist.mjs`、`_dist/安装手册.md` 与 `tests/lib/cockpit/retired-entry-carrier.e2e.mjs` / `tests/contracts/readme-facts.spec.mjs` 全面对齐统一 `BizSim Cockpit` 右侧栏分段 + 左侧栏 `Cases` + 会话内 `Decision` 视图，全仓活跃载体零中英文旧四标签列表或 `new-simulation` 残余。
- AC4: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `usage` 标明 `[--home <dir>]` 可选，并由 `tests/cli/surface.e2e.mjs` 断言覆盖。

## Change map

- change_count: 1
- changes: `cockpit-pack-carrier-alignment`
- carried_by: none
- why_this_many: 同属 v0.5.6 交付面（`cockpit` 规范、客户端入口注册与 Pack/CLI 外部载体说明）的同源对齐，合并在一个有界 `contract` 变更内审阅最清晰。
- not_split_because: 客户端 `onCreate` 清理、`cockpit` 规范修订与 Pack 载体说明共享同一条 `retired-entry-carrier` / `cockpit-client` 验证链，拆分会产生中间态断层。
- landing_order: 1/1 `cockpit-pack-carrier-alignment`

## 落地关联

- change: `cockpit-pack-carrier-alignment` (archived 2026-11-28)

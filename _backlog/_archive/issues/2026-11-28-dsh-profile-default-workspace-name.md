---
status: 已结
opened: 2026-11-28
type: Feature
review: agent
reviewed: 2026-11-28
reviewer: subagent:4bab2a10-c816-48cf-ae61-11f04cb94f9e
review_note: AC1: packages/bizsim-pack/cordis.patch.yml + dsh --profile bizsim --dump-config (default + --patch acme-bsim-workspace); AC2: tests/lib/host/host-default-workspace.spec.mjs :: profile Cordis config customizes default workspace leaf name across bootstrap, GET /bizsim/workspace, and POST /bizsim/workspace/default, and invalid names fail closed; AC3: tests/contracts/cockpit-settings-client.spec.mjs :: SettingsTab renders profile-configured defaultWorkspaceName from GET /bizsim/workspace on its switch button + tests/contracts/cockpit-cases-client.spec.mjs + live dev GUI GET /bizsim/workspace; AC4: vendor gate PASS (zero edits in vendor/dsh/); triggers T-001..T-024 scanned, none fire.
---

# Issue: 支持按 profile 配置 BizSim 默认工作区叶子目录名

## 问题与期望结果

DSH 宿主在 `vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts` 硬编码了 `DEFAULT_WORKSPACE_DIRECTORY = 'default-workspace'`，而在前序变更 `default-bsim-workspace` 中，BizSim 也在 `packages/bizsim-pack/src/host/default-workspace.mjs` 里写死了 `DEFAULT_BSIM_WORKSPACE_DIR = 'default-bsim-workspace'`，并且 Cockpit 一键切换按钮文案也写死了字面量 `default-bsim-workspace`。

在严格遵守 `vendor/dsh` 只读铁律（CHARTER §1）的前提下，BizSim 拥有独立的 profile 与 Cordis 组合配置层（`packages/bizsim-pack/cordis.patch.yml` → `$DSH_HOME/profiles/<p>/cordis.patch.yml` → `--patch`），应当借助自己的 profile 配置能力，让不同 profile 可以声明式配置各自的默认工作区叶子目录名（默认仍为 `default-bsim-workspace`）。

期望结果：
1. `packages/bizsim-pack/cordis.patch.yml` 的 `bizsim-hitl-answerer` 行声明默认配置 `defaultWorkspace.directoryName: default-bsim-workspace`；任意 profile patch 或 `--patch` 可覆写 `defaultWorkspace.directoryName`（以及可选的 `documentsDir` / `enabled`），环境变量 `BSIM_DEFAULT_WORKSPACE_DIR` 可作为进程级兜底。
2. 宿主首启引导（`bootstrapDefaultWorkspace`）与 `POST /bizsim/workspace/default` 统一读取 profile 配置的 `directoryName`，严格校验单段合法目录名并拒绝越界路径及保留名 `default-workspace`。
3. `GET /bizsim/workspace` 在保留 `workspace` / `source` / `exists` 语义不变的前提下暴露 `defaultWorkspaceName`，Cockpit 设置页与案件空态的一键切换按钮动态展示该名称（中英双语），无需改动 `vendor/dsh/`。

## 当前情况

1. `packages/bizsim-pack/cordis.patch.yml` 挂载 `bizsim-hitl-answerer`（`name: 'dsh-bizsim-pack'`）时未声明 `config.defaultWorkspace.directoryName`。
2. `packages/bizsim-pack/src/host/default-workspace.mjs` 仅接受 `documentsDir` / `enabled` / `home`，叶子目录名写死为 `default-bsim-workspace`。
3. `packages/bizsim-pack/src/cockpit/routes.mjs` 未把 `config.defaultWorkspace` 传入 `workspaceRoute` / `defaultWorkspaceRoute`，`GET /bizsim/workspace` 未返回 `defaultWorkspaceName`，客户端按钮写死 `default-bsim-workspace`。

## 未决问题（已收口）

1. **配置承载体**：挂在 pack 自有的 `bizsim-hitl-answerer`（`dsh-bizsim-pack`）行 `config.defaultWorkspace.directoryName`，遵循 DSH 标准 patch 覆盖顺序（bundle → profile patch → home patch → `--patch`），零改动 `vendor/dsh/`、不侵占宿主 `workspace-controller` 行（遵守礼貌客 D65）。
2. **叶子名安全校验**：仅允许单段非空目录名，拒绝 `.`、`..`、路径分隔符 `/` `\`、NUL 及 DSH 保留名 `default-workspace`；非法配置 fail-closed（`POST /bizsim/workspace/default` 返回 `400`，启动引导记告警且不建目录）。
3. **Cockpit 文案动态化**：`settings.useDefaultBsimWorkspace` 改为插值模板 `使用 {name}` / `Use {name}`，默认 `name` 为 `default-bsim-workspace`，从 `GET /bizsim/workspace` 的 `defaultWorkspaceName` 读取 profile 实际配置名。

## 下一步

1. 通过 `pnpm openspec:new profile-default-workspace-config --issue 2026-11-28-dsh-profile-default-workspace-name` 开启 OpenSpec 变更。
2. 先红后绿实现配置声明、叶子名解析与校验、路由透传及 Cockpit 动态按钮文案，重建 `client/client.js`。
3. 实测 `dsh --profile bizsim --dump-config`、隔离 dev GUI 与全套门禁/单测，经独立评审后归档收口。

## 方案与取舍

- **采用方案（基于自有 profile Cordis 配置声明式定制）**：
  - 在 `packages/bizsim-pack/cordis.patch.yml` 的 `bizsim-hitl-answerer` 行声明 `config.defaultWorkspace.directoryName: default-bsim-workspace`，profile patch / `--patch` 覆写即生效。
  - 在 `packages/bizsim-pack/src/host/default-workspace.mjs` 增加 `resolveDefaultWorkspaceDirName`（优先级：profile config `directoryName` → `BSIM_DEFAULT_WORKSPACE_DIR` → `default-bsim-workspace`）与单段安全校验。
  - `index.js` 将 `config?.defaultWorkspace` 同时传给 `installDefaultWorkspaceBootstrap` 与 `registerCockpitRoutes`；`GET /bizsim/workspace` 增加 `defaultWorkspaceName` 字段；Cockpit `SettingsTab` 与 `Cases` 读取并动态渲染按钮文案。
- **放弃备选**：
  - 修改 `vendor/dsh` `WorkspaceController.Config`：违反 CHARTER §1 铁律。
  - 在 bundle patch 里强行覆盖宿主 `workspace-controller` 行：违反 D65 礼貌客原则，且 `workspace-controller` 仍会拼接硬编码 `default-workspace`。

## 验收标准

- AC1: `packages/bizsim-pack/cordis.patch.yml` 为 `bizsim-hitl-answerer` 声明 `defaultWorkspace.directoryName: default-bsim-workspace`，真实 `dsh --profile bizsim --dump-config` 可见该配置且 profile patch 可覆写。
- AC2: 宿主首启引导与 `POST /bizsim/workspace/default` 均遵守 profile 配置的 `directoryName`（及 `BSIM_DEFAULT_WORKSPACE_DIR` 兜底），非法叶子名（含 `..`、分隔符、`default-workspace`）被 fail-closed 拒绝。
- AC3: `GET /bizsim/workspace` 返回 `defaultWorkspaceName` 且保持 `workspace`/`source`/`exists` 兼容；Cockpit 设置页与案件空态按钮按配置名动态渲染中英双语文案并正常切换。
- AC4: 零改动 `vendor/dsh/`。

## Change map
- change_count: 1
- changes: profile-default-workspace-config
- why_this_many: One cohesive contract change threading profile-level `defaultWorkspace.directoryName` from Cordis config through host bootstrap/routes (`host-boundary`) to Cockpit switch button copy (`cockpit`).
- not_split_because: The Cordis config schema/host validation and the cockpit dynamic display of that configured name form one end-to-end profile customization capability.
- landing_order: profile-default-workspace-config

## 落地关联

- change: `profile-default-workspace-config` (archived 2026-11-28)

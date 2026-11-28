---
status: 推敲中
opened: 2026-11-28
type: Task
---

# Issue: DSH host gap: 支持按 profile 配置默认工作区叶子目录名

## 问题与期望结果

DSH 宿主目前在 `vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts` 硬编码了 `DEFAULT_WORKSPACE_DIRECTORY = 'default-workspace'`，`WorkspaceController.Config` 仅暴露 `documentsDirectory`（覆盖系统 Documents 根目录）和 `documentsLookupTimeoutMs`，无法由 profile 或 bundle 声明独立的默认工作区叶子目录名（例如 BizSim 使用 `default-bsim-workspace`）。

期望结果：
1. DSH 上游 `WorkspaceController`（`@deepseek-ai/dsh-api-workspace-controller`）支持通过配置项（如 `defaultWorkspaceDirectory?: string`）覆盖首次启动的默认工作区叶子目录名，并与 `workspaceDisplayTitle` 对齐。
2. 上游合入并随 `vendor/dsh` 升级后，BizSim 可直接在 `cordis.patch.yml`（或 profile 层）声明 `default-bsim-workspace`，并评估简化/退场 `packages/bizsim-pack/src/host/default-workspace.mjs` 中的启动注册引导逻辑。

## 当前情况

1. 遵守 `vendor/dsh` 只读铁律（CHARTER §1），BizSim 不在本地修改 `vendor/dsh/`。
2. BizSim 已在 `2026-11-28-default-bsim-workspace`（OpenSpec 变更 `default-bsim-workspace`）中通过公开 `ctx.workspaceRegistry` 缝隙实现了纯 pack 侧的 `default-bsim-workspace` 首启注册与 Cockpit 一键切换。
3. 本卡用于追踪 DSH 宿主上游扩展需求；在宿主发布相应能力前保持 `推敲中`。

## 未决问题

1. DSH 上游是否接受在 `WorkspaceController.Config` 增加 `defaultWorkspaceDirectory` 字段，以及是否允许 bundle 层礼貌声明该默认值。
2. 上游若支持自定义叶子目录名，客户端 `workspaceDisplayTitle` 是否继续仅本地化 `default-workspace` 而原样保留自定义目录名。

## 下一步

1. 向 DSH 上游提交 `workspace-controller` 配置扩展需求。
2. 待未来 `vendor/dsh` 升级包含该能力时，再评估是否简化 BizSim 的宿主首启引导代码并决定本卡的 `## Change map`。

## 方案与取舍

- **当前取舍**：严格保持 `vendor/dsh` 只读；短期以 `packages/bizsim-pack/src/host/default-workspace.mjs` 作为合规的公开缝隙实现，长期等待宿主提供声明式配置项后收口。

## 验收标准

- AC1: 当 pinned `vendor/dsh` 提供按 profile/bundle 配置默认工作区叶子目录名的公开配置项后，BizSim 评估并完成对接或关闭本卡。
- AC2: 零改动 `vendor/dsh/`（仅通过受控的宿主版本升级变更接收上游能力）。

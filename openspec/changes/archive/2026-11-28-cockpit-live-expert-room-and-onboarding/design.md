# Design: cockpit-live-expert-room-and-onboarding

## Context

`packages/bizsim-pack` 已具备 `Brief` / `Process` / `Settings`、`Cases` 以及 `Decision Studio` 全部核心阅读与 What-If 能力。上游 `vendor/dsh` 提供三个尚未完全利用的扩展槽位，分别对应多代理推演现场、冷启动输入提示与案例产物预览回流：

1. `tool.call.toolview` (`ui-tool/src/client/tool/ToolCallTree.tsx`, `models/raw-tool-call.ts`)：按工具名键值派发，`ToolResultNode.content` 在异步启动子代理后通常只携带 `started subagent <childId>`，参数以字符串 JSON 形式存在 `call.argsRaw` 中，结果节点在 `block.call` 下携带原始调用信息。
2. `conversation.input.dock` (`ui-conversation/src/client/contract/slots.ts`, `input.ts`)：仅在拥有 Session 时渲染于输入框上方，传入 `{ session, input, useConversation, useInput, inputActions }`；新创建的空白 session 在未显式切换 preset 时 `summary.projectionValues?.agentPreset` 可能为 `undefined`（此时需由 `ctx.remote.agentPresets.list()` 检查 `isDefault` 是否为 `'lead'`）。
3. `sidebar.right.tab.document.actions` (`ui-sidebar-documentpreview/src/client/TextPreview.tsx`)：传入 `{ absolutePath }`，位于右侧文件预览顶栏最右侧。

## Goals / Non-Goals

- **Goals**:
  - 在严守每个客户端 `.mjs` 文件 ≤ 400 行、零 hex、零字面 `runs/` 门禁下，通过独立模块化拆出 `tool-views.mjs`、`quickstart.mjs` 与 `doc-actions.mjs`；
  - 对非 BizSim preset、非空白/已有草稿/已绑定案例会话以及非案例绝对路径做到 **100% 静默零渲染**；
  - H1/H2 待决时引导读者目光集中到 `Brief` 的反方与决策提问节，且清理宽屏 `Decision Studio` 底部悬浮输入遮挡与 `EvidenceCoverageBar` `conflicting: 0` 边界。
- **Non-Goals**:
  - 不修改 `vendor/dsh/` 或在 `export const inject` 中增加强依赖；
  - 不通过任何手段自动提交用户聊天消息或写盘案例 `state.json`；
  - 不伪造子代理未返回的结论摘要，仅展示参数意图、实时运行态、安全产物链接及 `panelist` 已有落盘裁决标签。

## Decisions

1. **ToolView 状态与文本来源严格只读事实源**：
   - 从 `block` 中安全解析 `args`（兼容 `{ block.call.argsRaw }` 与预解析 `{ block.args }`），提取 `description` 与以相对路径形式出现且不含 `..`/协议头的受限产物路径；
   - 匹配 `/^started (?:background subagent job|subagent) (\S+)$/` 拿到 `childId` 并订阅 `useSessions` 跟踪运行/完成态；仅在 `toolName === 'panelist'` 且本地缓存 `studio`/`process` 中能以镜头名匹配到真实裁决时追加裁决 `Tag`。
2. **QuickstartDock 四重守卫 + `agentPresets` 一次性缓存**：
   - `agentPreset` 为明确字符串且不是 `'lead'` → 立即 `return null`；为 `'lead'` → 允许；为 `undefined` → 读取 `props.hostDefaultPreset` 或通过可选 `remote.agentPresets.list()` 缓存解析，非 `'lead'` 时 `return null`；
   - 同步提供 `resetQuickstartState()` 注册到 `onStoreReset`，保证插件卸载即清空闭环状态与关闭记录。
3. **CaseDocActions 严格路径与只读摘要回源**：
   - 使用 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 正则（满足 `cockpit-client.spec.mjs` 禁止字面 `runs/` 门禁）筛选案例文档；
   - 复制一页纸优先请求既有只读端点 `GET /bizsim/final?run=<runRoot>`（解析 JSON `.markdown`/`.content`/`.text` 或纯文本回落），请求失败时用本地已缓存 `projection.brief` 组装可读摘要并调用 `PRIMITIVES.writeClipboard`（经 `dshWriteClipboard` 安全降级）。

## Alternatives

- **`documentPreviews` 全局扩展方案（已否决）**：DSH 文档预览注册按文件后缀全局接管，注册 `.md` 或 `.json` 会越权覆盖宿主通用文档预览。改用带 `absolutePath` 的 `sidebar.right.tab.document.actions` 是唯一零污染原生产路。
- **把 `tool-views` / `quickstart` / `doc-actions` 写入 `surfaces/ambient.mjs`（已否决）**：`ambient.mjs` 已 291 行且职责为会话头/进度/交付卡片，拆分三个独立小模块可各自保持在 130–240 行内，职责单一且易单测。

## Risks / Trade-offs

- **词典 400 行水线逼近**：当前 `dictionaries-zh.mjs`（352 行）与 `dictionaries-en.mjs`（351 行）距离 400 行余量约 48 行。本次优先保持键表紧凑以单文件留在 `<= 395` 行；若需超限则按规划拆扩展词典文件并同步调整白名单正则。

## Migration Plan

- `pnpm build:client` 重编 `packages/bizsim-pack/client/client.js`，向后兼容所有既有测试与 `19` 个公开导出名；无需迁移用户数据或 `state.json`。

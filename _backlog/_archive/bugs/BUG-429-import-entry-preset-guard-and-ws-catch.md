---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-intake-client-dsh-contract
family: none
review: agent
reviewed: 2026-12-03
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-429-import-entry-preset-guard-and-ws-catch RED then GREEN; archived with fix-intake-client-dsh-contract
---

# BUG-429: ImportFolderEntry leaks on non-Lead default profiles and QuickstartDock workspace switch drops rejections

## 症状

1. 当空白会话尚未显式绑定 `agentPreset` 且 Host 默认 preset 不是 `lead`（例如默认 `analyst` 或未设置默认）时，`QuickstartDock` 正确隐藏，但 `ImportFolderEntry` 仍在输入框工具栏中显示「资料文件夹」按钮，与 Lead-only 边界不一致。
2. 在 `QuickstartDock` 中点击「切换到默认 BizSim 工作区」（`onUseDefaultWorkspace`）且 `/bizsim/workspace/default` 返回错误/Promise reject 时，点击回调未捕获该 Promise，产生未处理拒绝（unhandled rejection）且界面无任何错误反馈。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（空白会话入驻入口仅限 Lead 会话；工作区切换失败须有可感知错误反馈，不得产生未处理 Promise 拒绝）

## 根因

- **Trigger**：
  1. 在非 Lead 默认 profile 上渲染无显式 `projectionValues.agentPreset` 的空白会话。
  2. 在 `default-workspace` 横幅点击一键切换按钮且 `onUseDefaultWorkspace()` 返回 rejected Promise。
- **Mechanism**：
  1. `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` 中 `ImportFolderEntry` 只检查了 `preset && preset !== 'lead'`，当 `preset` 为 `undefined` 时直接放行，未复用 `QuickstartDock` 的 `readHostDefaultPreset` / `hostDefaultPreset` 门控逻辑。
  2. `packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 中 `renderCueBanner` 的按钮 `onClick` 直接调用 `props.onUseDefaultWorkspace()` 丢弃返回的 Promise，既未 `.catch()` 也未把失败写入 session intake 状态提示用户。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`（`ImportFolderEntry`）、`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`（`QuickstartDock`、`renderCueBanner`、`resolveLeadDefaultPreset`）、`packages/bizsim-pack/src/client/registration.mjs`（为 `ImportFolderEntry` 传入 `resolveRemote`）。
- **Boundary**：`hostDefaultPreset === 'lead'` 或显式 `agentPreset === 'lead'` 的空白会话仍正常显示 `ImportFolderEntry`；切换工作区成功时清除旧错误状态并正常切换。
- **Falsifier**：
  1. 渲染 `ImportFolderEntry` 传入空白会话（无 `agentPreset`）且 `hostDefaultPreset: 'analyst'`，返回 `null`。
  2. 在 `QuickstartDock` 触发切换工作区按钮且 `onUseDefaultWorkspace: () => Promise.reject(new Error('disk full'))`，无未处理拒绝且 session intake 状态记录该错误以便界面提示。

## 复现

1. 渲染 `ImportFolderEntry({ sessionId: 's1', session: { blank: true, cwd: '/ws' }, hostDefaultPreset: 'analyst', onImportFolder: () => {} })`：当前非空渲染按钮而非 `null`。
2. 渲染 `QuickstartDock`（`cwd: '/dsh/workspaces/default-workspace'`、`onUseDefaultWorkspace: () => Promise.reject(new Error('ws failed'))`）并调用切换按钮 `onClick`：当前产生 unhandled rejection 且 `getIntakeState(sid)` 为 `null`。

## 本该红的检查

P2 边界与异常注入检查面：未对 `ImportFolderEntry` 施加与 `QuickstartDock` 相同的非 Lead 默认 profile 门控测试，也未对 `onUseDefaultWorkspace` 注入失败 Promise 测试。

## 修复编组

- 编组: cluster
- 共同契约: Executive Concierge 客户端导引与文件夹导入组件必须严格遵守 DSH `ui-conversation` / `ui-primitives` 真实槽位与输入契约，并保证空白 Lead 会话的所有交互反馈准确可见。
- 同组: BUG-425

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: ImportFolderEntry enforces host default preset gate and QuickstartDock surfaces rejected workspace switch errors
- 边界保持绿色: `hostDefaultPreset: 'lead'` 时 `ImportFolderEntry` 正常渲染；正常切换工作区仍成功。

## 红绿证据

- 先红: `node --test --test-name-pattern="ImportFolderEntry enforces host default preset gate and QuickstartDock surfaces rejected workspace switch errors" tests/contracts/cockpit-intake-concierge.spec.mjs` -> `AssertionError: ImportFolderEntry must stay hidden when host default preset is not lead`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-429-import-entry-preset-guard-and-ws-catch`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -264,10 +264,4 @@
     || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
     || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
-  if (typeof preset === 'string' && preset) {
-    if (preset !== 'lead') return null;
-  } else if (props.hostDefaultPreset !== undefined || props.remote || typeof props.resolveRemote === 'function') {
-    var remote = props.remote || (typeof props.resolveRemote === 'function' ? props.resolveRemote() : null);
-    var hostDef = props.hostDefaultPreset !== undefined ? props.hostDefaultPreset : readHostDefaultPreset(remote);
-    if (hostDef !== 'lead') return null;
-  }
+  if (typeof preset === 'string' && preset && preset !== 'lead') return null;
   if (typeof props.onImportFolder !== 'function') return null;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-client-dsh-contract/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/registration.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`

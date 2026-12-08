---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-intake-client-dsh-contract
family: none
review: agent
reviewed: 2026-12-03
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-427-quickstart-dismiss-hides-folder-feedback RED then GREEN; archived with fix-intake-client-dsh-contract
---

# BUG-427: Dismissing QuickstartDock permanently suppresses folder import status and error feedback

## 症状

在空白 Lead 会话中点击导引条右上角关闭按钮（`×`）收起 `QuickstartDock` 后，再点击输入框左下角工具栏的「资料文件夹」（`ImportFolderEntry`）导入文件夹：无论导入中（`importing`）、导入完成含扫描件警告（`ready` + `scannedPdf`）、还是导入报错（`error` / `dsh-default-workspace`），界面均无任何提示横幅反馈。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（文件夹导入必须向用户反馈导入中、已导入摘要/扫描件提示、以及工作区或格式错误与可恢复动作）

## 根因

- **Trigger**：用户点击 `QuickstartDock` 收起按钮将 `dismissedBySession[sid] = true`，随后通过独立的 `conversation.input.left` 按钮 `ImportFolderEntry` 触发文件夹导入。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 中 `QuickstartDock` 在计算 `cueNode` 之前无条件执行 `if (sid && dismissedBySession[sid]) return null;`，把空闲导引条的收起状态错误地扩大到了所有主动操作产生的 `intake` 状态反馈与 `isDefaultWs` 阻塞警告上。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`（`QuickstartDock`）。
- **Boundary**：点击收起后，空闲导引行（格式提示与 3 个入口按钮）仍应保持隐藏，只有当存在 `intake` 状态（`importing`/`ready`/`error`）或 `isDefaultWs` 时才展示对应提示横幅。
- **Falsifier**：点击收起按钮隐藏 `QuickstartDock` 后，触发 `importFolderForSession` 进入 `error` 或 `ready` 状态，`QuickstartDock` 重新渲染对应的 `.bsim-intake-cue` 横幅，同时空闲引导按钮行仍保持隐藏。

## 复现

1. 渲染 `QuickstartDock`（`sessionId: 's-dismiss'`），触发关闭按钮的 `onClick`。
2. 调用 `importFolderForSession`（模拟 Host 返回 `scanned_pdf` 错误或成功 `ready`）。
3. 重新渲染 `QuickstartDock`：当前返回 `null`，无任何 `.bsim-intake-cue`。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 漏掉了**状态交互边界检查面**：仅单独测试了 `QuickstartDock` 收起和单独测试了 `importFolderForSession` 反馈，未覆盖“先收起导引条 → 再从底部工具栏触发导入”的跨槽位交互路径。

## 修复编组

- 编组: cluster
- 共同契约: Executive Concierge 客户端导引与文件夹导入组件必须严格遵守 DSH `ui-conversation` / `ui-primitives` 真实槽位与输入契约，并保证空白 Lead 会话的所有交互反馈准确可见。
- 同组: BUG-425

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: QuickstartDock still renders folder import feedback cues after idle guide is dismissed
- 边界保持绿色: 收起后空闲状态（无 `intake`、无 `isDefaultWs`）仍返回 `null`。

## 红绿证据

- 先红: `node --test --test-name-pattern="QuickstartDock still renders folder import feedback cues after idle guide is dismissed" tests/contracts/cockpit-intake-concierge.spec.mjs` -> `AssertionError: folder import error cue must stay visible even after idle guide was dismissed`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-427-quickstart-dismiss-hides-folder-feedback`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -182,5 +182,5 @@
   var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
   if (!isBlank) return null;
   var dismissed = Boolean(sid && dismissedBySession[sid]);
-  if (dismissed && !intake && !isDefaultWs) return null;
+  if (dismissed) return null;
   if (view && view.data && view.data.run && !view.data.error) return null;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-client-dsh-contract/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`

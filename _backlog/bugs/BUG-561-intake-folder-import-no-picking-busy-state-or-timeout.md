---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-561: 导入资料文件夹在等待目录选择器期间无禁用/加载反馈、可叠加并发 RPC 且卡死永不恢复

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Folder import action copies external folder into workspace inbox and inserts relative path" / "recover cleanly from stalled empty-state folder pickers"）要求目录选择入口在异步弹窗期间提供清晰的进行中状态、防止重复并发提交，并在选择器挂起/不可用时可超时恢复（`Cases` 空态选择器已为此实现了 `picking` 禁用态与 10s 超时守卫）。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 在空白 Lead 会话点击 `QuickstartDock` 的「导入资料文件夹」或输入框工具栏的「资料文件夹」按钮。
  2. 浏览器发出 `POST /api/directoryPicker/pick`，但界面**没有任何加载/等待提示**（`cueText: null`）、两个按钮均**保持未禁用**（`disabled: false`），用户以为没点到再次点击会叠加并发多个 `POST /api/directoryPicker/pick` 请求。
  3. 当系统目录弹窗在后台挂起或无响应超过 10 秒时，没有任何超时提示或恢复动作，用户完全陷入无反馈黑洞。

## 根因

- **Trigger**：用户点击 `QuickstartDock` 或 `ImportFolderEntry` 的文件夹导入按钮，触发 `importFolderForSession` 调用异步 `uiWorkspace.pickDirectory()`。
- **Mechanism**：`surfaces/intake-actions.mjs`（`importFolderForSession`）直到 `uiWorkspace.pickDirectory()` resolve 后才调用 `setSessionState(sessionId, { status: 'importing' })`，在调用 `pickDirectory()` 之前既没有进入 `picking` 忙碌态（导致 `ImportFolderEntry` 的 `disabled: busy` 为 `false`，`QuickstartDock` 按钮无禁用也无提示，且允许并发重入），也没有像 `surfaces/cases.mjs`（`pickGuardRef` / `pickTimeoutMs`）那样设置可恢复的挂起超时与代际取消守卫。
- **Boundary**：用户正常在原生目录选择器中选中文件夹后仍应进入 `importing` → `ready` 并插入 `manifestRel`；用户主动取消目录选择器仍应静默恢复为空闲态不报错。
- **Falsifier**：在 mock 永不 resolve 的 `uiWorkspace.pickDirectory()` 下点击 `ImportFolderEntry` / `QuickstartDock` 导入按钮：修复前按钮始终可重复点击且 10s 后无任何状态提示；修复后立即进入忙碌禁用态阻止并发调用，超时后恢复按钮并展示明确可恢复提示。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`，打开一个空白 Lead 会话（工作区为 `default-bsim-workspace`）。
2. 在浏览器点击 `QuickstartDock` 中的「导入资料文件夹」或工具栏「资料文件夹」按钮。
3. 观察网络与 DOM：`POST /api/directoryPicker/pick` 挂起期间，DOM 中无任何提示横幅（`cueText: null`），按钮 `disabled` 为 `false`，再次点击继续发出新的 `POST /api/directoryPicker/pick`，等待 10 秒以上仍无任何超时或恢复提示。

## 本该红的检查

- **空间 / 断言缺口**：`tests/contracts/cockpit-intake*.spec.mjs` 仅用立即 resolve 的 mock `pickDirectory()` 测试，未覆盖 pending 期间的忙碌禁用态、防重入并发点击与 stalled picker 超时恢复。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（验证 `pickDirectory()` pending 期间 `ImportFolderEntry` 与 `QuickstartDock` 按钮禁用防重入、展示等待提示，并在超时后自动恢复）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`

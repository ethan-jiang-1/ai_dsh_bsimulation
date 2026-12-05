---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-553: 导入资料文件夹与选择项目目录在 Web 远程/SSH/无头环境必崩且绕过 Electron 原生选择器

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Folder import action copies external folder into workspace inbox and inserts relative path" / "Cases hub lists, groups, previews, and opens cases read-only"）要求多文件资料文件夹导入与项目目录选择在 Web/Desktop 等受支持部署下通过 DSH 原生目录选择器工作，不支持时需给出明确可恢复提示（`intake.err.noPicker` / `cases.pickUnavailable`）。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`、`surfaces/actions.mjs` 与真实 `vendor/dsh` 目录选择器实现）：
  1. DSH 的 `uiWorkspace.pickDirectory()`（`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts:391-395`）在所有环境都定义为函数并无条件发起 `directoryPicker.pick()` RPC；而宿主 `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts:54-62, 106-119` 在后端解析为 `'browse'` 模式时（**所有非 loopback 绑定、远程访问、SSH 启动、或无 `DISPLAY`/`WAYLAND_DISPLAY`+`zenity`/`kdialog` 的 Linux 环境**）直接抛出 `RemoteError('directory-picker/unavailable', 'directoryPicker.pick needs the native capability; the composed picker serves "browse"')`。
  2. BizSim 仅检查 `typeof uiWorkspace.pickDirectory === 'function'`，既不检查目录选择器能力也不走 DSH 的 `browse` 目录浏览流；点击「导入资料文件夹」或「选择项目目录」直接以英文底层 RPC 异常字符串失败（并归类为模糊的 `network` 通用错误 `导入资料失败：...`，而非 `intake.err.noPicker` 或浏览弹窗）。
  3. 同时，在 Electron Desktop 客户端中，DSH 自身 `vendor/dsh/packages/client/ui-directory-picker-native/src/client/index.ts:21-24` 优先调用 `globalThis.__DSH_DIRECTORY_PICKER__.pick()`；BizSim 绕过了该本地桥接直接调用 `uiWorkspace.pickDirectory()` 走宿主 RPC。

## 根因

- **Trigger**：用户在非 loopback Web / 远程 SSH / 无头 Linux（`browse` picker 能力）或 Electron Desktop（`__DSH_DIRECTORY_PICKER__`）环境下点击「导入资料文件夹」或「选择项目目录」。
- **Mechanism**：`surfaces/intake-actions.mjs`（`importFolderForSession`）和 `surfaces/actions.mjs`（`chooseProject`）假设 `typeof uiWorkspace.pickDirectory === 'function'` 即代表系统级原生目录选择可用，且直接调用 `uiWorkspace.pickDirectory()`：未探测 `globalThis.__DSH_DIRECTORY_PICKER__` 本地桥接，未适配 DSH 的 `directoryFlow` / `browse` 能力，也未将 `directory-picker/unavailable` 映射为 `no-picker` 错误码。
- **Boundary**：本机 loopback macOS / 带桌面环境的本地 Web 浏览器原生弹窗流程必须继续正常工作；用户取消选择仍须静默无副作用。
- **Falsifier**：在 `directoryPicker` 返回 `browse` 能力（或 `pickDirectory()` 拒绝 `directory-picker/unavailable`）与存在 `globalThis.__DSH_DIRECTORY_PICKER__.pick` 的两种环境下测试 `importFolderForSession` 与 `chooseProject`：修复后 Electron 优先使用本地桥接，`browse` 环境要么打开 DSH 浏览流要么准确映射为 `no-picker` 中文指引而非泄露英文 RPC 报错。

## 复现

1. 核对 `vendor/dsh/packages/host/directory-picker-auto/src/resolve.ts:55-61` 与 `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts:54-62, 106-119`：非 loopback/SSH/无头环境下后端服务为 `"browse"`，任何 `uiWorkspace.pickDirectory()` 调用必然抛出 `RemoteError('directory-picker/unavailable', 'directoryPicker.pick needs the native capability; the composed picker serves "browse"')`。
2. 在 `importFolderForSession`（`surfaces/intake-actions.mjs:241-285`）中模拟该拒绝：错误被 `.catch` 吞为 `errorCode: 'network'`，向用户展示 `导入资料失败：directoryPicker.pick needs the native capability; the composed picker serves "browse"`，且在无 `native` 能力的部署下入口按钮毫无替代流程。

## 本该红的检查

- **空间 / 入口缺口**：`tests/contracts/cockpit-intake*.spec.mjs` 仅 mock 了成功返回路径或 `undefined` 的 `uiWorkspace.pickDirectory`，从未覆盖真实 DSH `browse` 能力下的 `directory-picker/unavailable` 拒绝与 Electron `__DSH_DIRECTORY_PICKER__` 路径。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（覆盖 `browse` 能力 / `directory-picker/unavailable` 降级或浏览流，以及 `__DSH_DIRECTORY_PICKER__` 优先路径）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `vendor/dsh/packages/client/ui-directory-picker-native/src/client/index.ts`
- `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts`

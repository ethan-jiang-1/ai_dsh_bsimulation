---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-285: DSH 默认工作区触发 /bizsim/run-settings HTTP 400 致首屏显示未读取

## 症状

在全新或隔离 DSH home（如 `DSH_HOME=runtime/harness-home`）首次打开 Web GUI 时，Composer 左侧 `SettingsEntry` 按钮直接以报错文案显示为 **`设置 · 未读取`**（`settings · not read`），并在浏览器网络面板产生 `GET /bizsim/run-settings?workspace=.../workspaces/default -> 400 Bad Request`。

## 根因

- **Trigger → Mechanism → Symptom**: DSH 新会话默认选中内置默认工作区（路径位于 `$DSH_HOME/workspaces/default`）。`surfaces/settings.mjs` 在工作区存在时请求 `/bizsim/run-settings?workspace=<cwd>`；服务端 `packages/bizsim-pack/src/cockpit/routes.mjs` 中的 `workspaceOfRequest` 调用 `assertWorkspace(resolved, { packRoot, home })`，因该路径位于 `$DSH_HOME` 内（或目录尚为空/未建目录）直接抛出拒绝并响应 `HTTP 400`。前端 `useRunSettings` 将 `400` 归类为 `view.error`，于是 `settingsEntryLabel` 在首屏没有任何真实读写失败操作的情况下对用户显示刺眼的「未读取」错误态。
- **Adjacent boundaries**: 对明确禁止当成工作区的系统/越权路径（`packRoot` 自身、`runs/` 集合子目录、符号链接逃逸路径）必须保持拒绝（400/403）和红态防护；对真实用户项目目录损坏 `_run-settings.json` 也必须保持 `500` 及「未读取」提示且禁止静默覆盖原文件。
- **Falsifiable observation**: 在 `$DSH_HOME/workspaces/default` 上点击/查看 Composer `SettingsEntry` 时，若与未选中任何 BizSim 项目工作区的礼貌态一致（显示中性基础入口文案且不再发出或渲染 `HTTP 400` 报错），同时普通项目坏 `_run-settings.json` 仍报「未读取」，则本根因成立。

## 复现

1. 使用隔离空 `DSH_HOME=runtime/harness-home` 启动 `tools/dev/gui.sh` 并打开 Web 页。
2. 观察新会话底部 Composer 左侧 `SettingsEntry` 按钮（截图证据：`runtime/e2e/audit/wave1/journey-j1/J1-boot-and-tabs.png`），并用 `curl -i "http://127.0.0.1:<port>/bizsim/run-settings?workspace=$DSH_HOME/workspaces/default"` 可直接复现 `HTTP/1.1 400 Bad Request`。

## 本该红的检查

- `probes/e2e/dsh-page.mjs` 仅测试绑定到外部项目工作区后的页内快照，未检查 DSH 初次落地「默认工作区」时的网络 400 与 `SettingsEntry` 首屏显示。

## 修复编组

- 编组: solo
- 不并组: 属于默认内置工作区与 run-settings 可用性判定契约。

## 修好判据

- DSH 内置默认占位工作区不呈现红错/「未读取」状态（应识别为无外部项目工作区或礼貌显示基础入口 `设置` / `Settings`，并可在 `Settings` 面板提示先选择项目工作区）；真实外部工作区读取 `_run-settings.json` 失败或格式损坏时仍严格显示 `设置 · 未读取` 且不覆盖。
- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `default DSH internal workspace does not trigger unreadable run-settings error badge`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.mjs`（`workspaceOfRequest`、`runSettingsRoute`）
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`settingsEntryLabel`）
- `packages/bizsim-pack/src/client/settings.mjs`（`useSessionWorkspace`、`useRunSettings`）

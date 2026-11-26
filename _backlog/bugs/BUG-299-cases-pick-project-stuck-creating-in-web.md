---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-299: 零工作区点击选择项目目录后按钮误显示正在创建…并在无弹窗环境永久卡死禁用态

## 症状

在没有任何已注册案件工作区的冷启动 `$DSH_HOME` 下，进入 `Cases` 页面点击引导按钮「选择项目目录」：

1. 按钮文案立即变成不准确的 **`正在创建…`**（用户此时只是想打开目录选择器，尚未创建任何案件或工作区）；
2. 在纯 Web 浏览器或无原生文件选择器弹窗支持环境下，`uiWorkspace.pickDirectory()` 既不会弹出 Web 路径选择器也不会迅速 reject 取消，导致该按钮**永久处于灰色禁用 + 「正在创建…」卡死状态**，只能刷新或切走重进。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `Cases` 空引导分支在点击「选择项目目录」时将 `picking.busy` 设为 `true`，且文案直接复用了 `tr(t, 'new.submitting')`（「正在创建…」），并无条件依赖 `props.pickProject()`（调用 `actions.mjs` `chooseProject` → `uiWorkspace.pickDirectory()`）的 Promise 返回或取消（`null`）；当宿主 `pickDirectory()` 在无原生桌面文件框的 Web/headless 环境中挂起未决或无响应时，按钮即无限停留在禁用态 `正在创建…`。
- **Adjacent boundaries**: 桌面端支持原生系统选文件夹弹窗时，取消选择（返回 `null`）必须保持零写入并展示温和的取消说明（`cases.pickCanceled`），选中有效项目目录必须正常创建工作区并刷新列表。
- **Falsifiable observation**: 在无弹窗浏览器端点击「选择项目目录」，当前观察到按钮变灰显示 `正在创建…` 且 `hasDialog: false` 长时间不变（`runtime/e2e/audit-r2/wave2b/03-zero-ws-pick-project-click.png`）；改用独立选目录提示文案并合理处理无响应/非可用态即可解除卡死。

## 复现

1. 使用无外部项目工作区的 `$DSH_HOME` 启动 DSH Web GUI（纯浏览器打开）。
2. 进入左栏 `案件` 页面，点击「选择项目目录」。
3. 实机截图：`runtime/e2e/audit-r2/wave2b/03-zero-ws-pick-project-click.png`、`runtime/e2e/audit-r2/wave2b/report.json`。

## 本该红的检查

- 单元测试传入即刻 resolve/reject 的 mock `pickDirectory` 测试 `chooseProject`，未在真实无弹窗 Web 浏览器环境点击按钮观测文案与 Promise 挂起状态。

## 修复编组

- 编组: solo
- 不并组: 属于 `Cases` 零工作区选目录 UI 反馈与文案边界（`cases.mjs` + 字典）。

## 修好判据

- 为选目录加载态提供准确双语文案（如「正在选择目录…」而非「正在创建…」），同时当宿主处于纯浏览器无目录弹窗或超时未响应时能及时恢复按钮可交互或给出明确指引（如通过左侧边栏工作区 `+` 添加文件夹）。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` 空工作区引导按钮）
- `packages/bizsim-pack/src/client/dictionaries-zh.mjs`（选择中提示文案）
- `packages/bizsim-pack/src/client/dictionaries-en.mjs`（对应英文提示文案）

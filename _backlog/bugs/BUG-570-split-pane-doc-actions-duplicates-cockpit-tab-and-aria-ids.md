---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-570: 分屏预览文档后点「简报」或深链触发重复打开第二个 BizSim Cockpit 标签并造成 DOM/ARIA ID 冲突

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Unified right-sidebar tab is read-only, discoverable, and session-local" / "Client uses DSH native primitives, brand identity, and accessible responsive layout"）要求右侧栏保持单一统一的 `BizSim Cockpit` 标签页，点击文档预览栏「简报」（`回到决策简报`）或输入框「设置」深链应聚焦/切换到已打开的 `BizSim` 标签页并保持 ARIA `id`/`aria-controls`/`aria-labelledby` 全局唯一。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 从 `案件` 打开 `case-rich`，右栏分栏 1 自动打开 `BizSim` Cockpit（显示 `简报`）。
  2. 点击底部 `FINAL`（或 `BASIS.md`），文档以分屏模式在右栏分栏 2 打开（`preferNewPane: true`）。
  3. 点击分栏 2 `CaseDocActions` 的 **`简报`** 按钮（或在分栏 2 聚焦状态下点击输入框 `设置 · 自动`）。
  4. 右侧栏**并未切回分栏 1 的现有 `BizSim` 标签，而是在分栏 2 重复打开了第二个 `BizSim` Cockpit 标签**，导致右侧栏同时并排显示两份一模一样的半宽简报（`[data-bizsim-shell="cockpit"]` 数量 `1 → 2`），且两份 `CockpitHub` 在同一文档中渲染出重复的硬编码 DOM ID（`#bsim-hub-tab-brief` / `#bsim-hub-tab-process` / `#bsim-hub-tab-settings` / `#bsim-hub-panel-brief`），直接破坏 `aria-labelledby` / `aria-controls` 无障碍语义（Playwright 严格选择器 `.bsim-segmented [role="tab"]` 直接报错 `resolved to 2 elements`）。

## 根因

- **Trigger**：在右栏通过 `openCaseDocument`（`preferNewPane: true`）分屏打开文档后，点击 `CaseDocActions` 的「简报」按钮或任意 `sidebarRight.openTab(KIND, ...)` 深链（`SettingsEntry`、`SessionHeaderChip`、`CaseProgressDock`）。
- **Mechanism**：根据真实 `vendor/dsh/packages/client/ui-sidebar-right/README.zh.md:93`，DSH 的页签 `openTab` **只在目标分栏内去重**（`页 tab 始终只在目标分栏内去重`）；当分栏 2 处于激活态时，调用 `sidebarRight.openTab(KIND, { params: { section } })` 若不通过 `sidebarRight.openTabs.getSnapshot()` 查找已存在的 `KIND` 标签所在 `paneId` 并定向激活/导航，就会在分栏 2 新开一份重复的 `BizSim` 页签。同时 `surfaces/cockpit-hub.mjs:68-70, 100-101` 将 `id` 硬编码为全局固定字符串（未使用 `React.useId()`）。
- **Boundary**：单分栏模式下点击 `SettingsEntry` / `SessionHeaderChip` / `CaseProgressDock` 深链切换到 `brief` / `process` / `settings` 必须继续生效；右栏未打开 `BizSim` 时仍须正常新建一个 `BizSim` 标签页。
- **Falsifier**：在真实 dev GUI 打开 `case-rich` → 点 `FINAL` 分屏打开 → 点分栏 2 的 `简报` 按钮：修复前 `[data-bizsim-shell="cockpit"]` 数量变为 `2` 且 `#bsim-hub-tab-brief` 重复；修复后聚焦回分栏 1 的唯一 `BizSim` 标签（数量保持 `1`），且 `CockpitHub` 使用唯一 ARIA ID。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 浏览器打开 dev GUI → 进入 `案件` → 点击 `case-rich` 的 `打开`（右栏分栏 1 打开 `BizSim`）。
3. 点击右栏 `简报` 底部的 `FINAL` 链接，文档在分栏 2 分屏打开。
4. 点击分栏 2 顶部的 `简报`（`回到决策简报`）按钮。
5. 观察右侧栏出现两个并排的 `BizSim` Cockpit，`document.querySelectorAll('[data-bizsim-shell="cockpit"]').length === 2` 且 `document.querySelectorAll('#bsim-hub-tab-process').length === 2`。

## 本该红的检查

- **入口 / 空间缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 仅断言 mock `openTab` 被调用，未在真实 DSH 多分栏 `SidebarRightController` 下验证分屏后返回简报的去重与 DOM ID 唯一性。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（分屏打开文档后触发 `openTab(KIND, ...)` 优先复用已存在的 `BizSim` 标签所在分栏，不重复创建第二个 `BizSim` 标签，且 `CockpitHub` 使用实例唯一 ID）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- `packages/bizsim-pack/src/client/registration.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `vendor/dsh/packages/client/ui-sidebar-right/README.zh.md`

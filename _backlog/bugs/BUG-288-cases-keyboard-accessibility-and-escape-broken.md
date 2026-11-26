---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-288: Cases 卡片不可键盘聚焦且选中后按 Esc 无法收起右画布预览

## 症状

在 `Cases` 页面使用鼠标点击或键盘操作时存在两项键盘无障碍缺陷：

1. 案件列表卡片（`.bsim-case`）无法通过 `Tab` 键获得键盘焦点，也不能通过 `Enter` / `Space` 选中打开右画布只读预览。
2. 当用户用鼠标点击一张案件卡片打开右侧预览画布后，按 `Escape` 键**无法**关闭预览画布（仅当用户额外用鼠标点进了右侧详情栏内的某个按钮使焦点落入 `<section className="bsim-cases-page">` 子树内部时，按 `Escape` 才生效）。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 中的 `CaseCard` 直接渲染了一个没有 `tabIndex={0}`、`role` 与 `onKeyDown` 的 `<div className="bsim-case" onClick={select}>`。点击非交互 `<div>` 会让浏览器将焦点重置回 `document.body`，因此绑定在 `<section className="bsim-cases-page" onKeyDown={...}>` 上的 `Escape` 监听器根本收不到键盘事件；同时 `Tab` 顺序也会完全跳过整张卡片而只停在卡片内部的「打开」按钮上。
- **Adjacent boundaries**: 点击卡片内部子按钮「打开」时必须继续 `stopPropagation()` 而不被卡片回车/点击抢占；卡片焦点高亮框（`focus-visible`）应遵循 DSH `--dsw-alias-state-business-primary` 视觉标准且 `DshMenuSurface`、`Cases` 关闭时都不产生冲突。
- **Falsifiable observation**: 用 CDP `Input.dispatchKeyEvent(Escape)` 在点击卡片后直接按键（不先点内部按钮），当前 `escDirect === false` 而聚焦内部按钮后 `escInside === true`；让 `CaseCard` 可聚焦且 `Escape` 可可靠触发关闭后，`escDirect` 与 `Tab + Enter` 均将转绿。

## 复现

1. 打开「案件」视图并鼠标点击任意一张案件卡片打开右侧简报预览。
2. 直接按下键盘 `Escape` 键（自动化复现记录：`runtime/e2e/audit/wave3d/report.json` `W3D-02.keyboard-escape-closes-cases-preview`: `{"escDirect":false,"escInside":true}`）。
3. 尝试仅用 `Tab` 键聚焦并预览另一张尚未打开的案件卡片。

## 本该红的检查

- 无交互测试验证过 `Cases` 卡片的 `Tab` 可达性以及选中卡片后直接按 `Escape` 清除 `selectedPath`。

## 修复编组

- 编组: solo
- 不并组: 属于 `Cases` Master-Detail 列表项与快捷键焦点边界。

## 修好判据

- 每一张有效案件卡均可键盘聚焦（含清晰 `:focus-visible` 焦点环）并通过 `Enter`/`Space` 选中；选中状态下在 `Cases` 页面直接按 `Escape`（包括文档层面兜底处理）能可靠收起右画布预览。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases card supports keyboard activation and Escape dismisses preview without internal focus`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseCard`、`Cases` `onKeyDown`）
- `packages/bizsim-pack/src/client/shell.mjs`（`.bsim-case:focus-visible`）

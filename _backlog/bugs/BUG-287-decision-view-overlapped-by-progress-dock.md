---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-287: 全屏决策视图底部被 CaseProgressDock 半透明遮挡文字

## 症状

在中栏会话标签页切换到全屏「决策」（`Decision` / `conversation.view`）视图后，底部输入区上方常驻的 `CaseProgressDock`（`conversation.input.dock`）会以半透明浮层姿态叠压在「决策」长页面的底部内容之上。在「决策」视图的 `还不知道的`（`What is still unknown`）分段处，正文文字（如 `DACH willingness to pay (critical) — analyst / interviews / 2026-11-15`）直接从 `case-rich · 有条件进入` 进度条圆点与标签背后透出并被遮挡，在浅色与深色主题下均造成明显的视觉重影和阅读干扰。

## 根因

- **Trigger → Mechanism → Symptom**: `registration.mjs` 将 `CaseProgressDock` 注入到始终悬浮在中栏下方的 `conversation.input.dock` 槽位，使其即使在用户切换到 `conversation.view`（「决策」全屏视图）时依然保持展示并悬浮在主滚动视口底端；同时 `shell.mjs` 中 `.bsim-dock` 的背景设为 `var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform))`（半透明表面令牌），且下层 `.bsim-view` 滚动区没有与 dock 隔离或为其预留底部非重叠安全距离，导致两者发生 Z 轴叠加与背景透字。
- **Adjacent boundaries**: 在常规「对话」（chat）标签页下，`CaseProgressDock` 仍需停靠在输入区上方以指示实时推演进度并支持折叠；「决策」视图本身需要清晰无遮挡地阅读敏感性表、正反方论证、未决问题与操作入口。
- **Falsifiable observation**: 当用户在「决策」视图中切换与滚动到页面中部/底部，不再看到任何正文文字从 `CaseProgressDock` 后方透出或被裁切，即可验证修复成立。

## 复现

1. 打开已绑定 `case-rich` 案件的活跃会话，折叠右侧栏（或通过顶栏溢出标签点击）进入中栏「决策」标签页。
2. 观察浅色与深色主题下 `还不知道的` 行与下方 `CaseProgressDock` 交界处（实机截图证据：`runtime/e2e/audit/wave3c/01-decision-full-dark.png`、`runtime/e2e/audit/wave3c/01b-decision-full-light.png`）。

## 本该红的检查

- 此前测试均只在「对话」标签页或右侧边栏测试 `.bsim-dock` 与 `.bsim-view`，未在真实 DSH 宿主上将两者同框切换到「决策」视图截图核查重叠与透明度。

## 修复编组

- 编组: solo
- 不并组: 这是 `conversation.view` 激活期与 `conversation.input.dock` 槽位层级/背景令牌问题，不同于 `BUG-289` 的粘性 `.bsim-footer` 与窄宽度响应问题。

## 修好判据

- 切换到「决策」全屏视图时，要么隐去多余的 `CaseProgressDock`（因为当前视口本身已是完整决策面板），要么使用不透明实底容器且确保上层滚动区绝不与其发生文字透出或遮挡；深色与浅色模式均清晰可读。
- 永久回归: `probes/e2e/dsh-page.mjs` :: `Decision full view does not overlap CaseProgressDock text in dark or light mode`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`CaseProgressDock`）
- `packages/bizsim-pack/src/client/shell.mjs`（`.bsim-dock`、`.bsim-view`）
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`DecisionView`）

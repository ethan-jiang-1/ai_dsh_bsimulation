---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-572: 专家评审 confidence 门禁接受 0..1 小数而 UI 写死 /5 与低置信度刻度，真实案件显示 0.6/5

## 症状

- **契约要求**：`packages/bizsim-pack/presets/panelist/preset.patch.yml:17` 与 `scaffold/templates/run/panel/verdict.template.json:4` 定义独立评审席 `confidence` 为 **`1–5`** 分制；门禁 `checkPanel` 与 Cockpit UI（`ProcessTab`、`PanelSpectrumMatrix`）必须对同一量纲保持一致，不得把 60% 置信度错报为 `0.6 / 5`（12%、1 格低置信度）。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI + `checkPanel` 门禁双重核验）：
  1. 工作区 `runtime/default-bsim-workspace/runs/` 下全部 5 个含专家评审的案件（`case-rich`、`case-blocked`、`case-symlink`、`case-legacy`、`case-malformed`）的 `panel/verdicts/*.json` 均记录 `"confidence": 0.6`（0..1 概率量纲）。
  2. 门禁 `packages/bizsim-pack/src/lib/gates/panel.mjs:183` 仅检查 `typeof verdict.confidence === 'number' && Number.isFinite(verdict.confidence)`，对 `0.6` **零报错放行**。
  3. 在真实浏览器打开 `case-rich` 或 `case-blocked` 的右栏 `过程`（`Process`）及 `Decision Studio` 专家矩阵，所有席位均渲染为 **`cfo 有条件 0.6 / 5`**、**`cmo 有条件 0.6 / 5`**、**`ops 有条件 0.6 / 5`**，且 `PanelSpectrumMatrix` 按 `>= 4 / >= 2` 阈值将其判为最低档 `low`（仅亮 1 颗点）——把 60% 中高置信度彻底曲解为 12% 极低置信度！

## 根因

- **Trigger**：评审席 JSON 写入 `0..1` 浮点置信度（如 `0.6`），或任何超出 `1..5` 范围的有限数字（如 `0`、`99`、`-1`）。
- **Mechanism**：
  1. `lib/gates/panel.mjs:183-185`（`checkVerdict`）未强制校验 `confidence` 处于 `1..5` 区间，放任 `0..1` 概率量纲通过门禁。
  2. `surfaces/process.mjs:170` 与 `surfaces/charts.mjs:192-197`（`PanelSpectrumMatrix`）无条件将 `confidence` 拼上 `/ 5` 并用 `>= 4 / >= 2` 映射置信度指示灯，既无量纲校验也未对历史 `0..1` 值做显式处理/归一化。
- **Boundary**：合法 `1..5` 刻度值（如 `3`、`4`、`5`）继续按 `3/5`、`4/5`、`5/5` 渲染并映射正确档位；`confidence` 为 `null`/`undefined` 时继续省略显示。
- **Falsifier**：
  1. 对含 `confidence: 0.6` 的 `panel/verdicts/cfo.json` 运行 `checkPanel`：修复前放行，修复后按 `1..5` 契约拒绝（或明确规定统一量纲）。
  2. 在 UI 中加载历史 `0.6` 或合法 `3`：不再出现 `0.6 / 5` + 1 格 `low` 的误导性展示。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 在浏览器进入 `案件` → 打开 `case-rich` → 切换到右栏 `过程` 标签页。
3. 滚动到「评审意见」分区，观察渲染文本：`cfo 有条件 0.6 / 5`、`cmo 有条件 0.6 / 5`、`ops 有条件 0.6 / 5`。
4. 同步对 `runtime/default-bsim-workspace/runs/case-rich` 运行 `checkPanel`（`packages/bizsim-pack/src/lib/gates/panel.mjs`），确认针对 `confidence: 0.6` 零报错。

## 本该红的检查

- **断言缺口**：`tests/lib/gates/gates.spec.mjs` 未测试越界 `confidence`（如 `0.6`、`0`、`6`、`-1`），且 UI 合约测试未覆盖历史 `0..1` 置信度与 `1..5` 刻度的边界。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`checkPanel` 强制校验 `confidence` 处于 `1..5` 合法区间，同时 Cockpit UI 避免对非 `1..5` 历史值渲染失真的 `0.6/5` 与错误 `low` 刻度）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.mjs`
- `packages/bizsim-pack/src/client/surfaces/charts.mjs`
- `packages/bizsim-pack/src/client/surfaces/process.mjs`

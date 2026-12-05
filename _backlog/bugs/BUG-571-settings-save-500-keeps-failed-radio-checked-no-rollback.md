---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-571: 运行设置保存返回 500 时单选卡片仍保持失败项勾选且无回滚与重试入口

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（"Run settings validate, serialize, persist per workspace, and resolve to posture"）与 `docs/architecture/cockpit.md` 要求运行设置界面真实反映磁盘落盘状态，保存失败时不得以乐观勾选态误导用户，且读取/保存失败时需提供清晰错误反馈与可恢复重试路径。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI，通过 Playwright `page.route` 注入故障 + 双重核验磁盘 `runtime/default-bsim-workspace/runs/_run-settings.json`）：
  1. 磁盘 `_run-settings.json` 为 `"pace": "auto"`。拦截 `POST /bizsim/run-settings` 返回 `HTTP 500`，在右栏 `BizSim Cockpit` → `设置` 点击 `慢（尽调）`（`pace="slow"`）。
  2. 双重核验：
     - 磁盘 `_run-settings.json` 未变化（仍为 `"pace": "auto"`），输入框左下角按钮退回裸 `设置`。
     - **但设置面板中 `慢（尽调）` 卡片依然保持高亮蓝框、`aria-checked="true"` 和 `✓` 勾选标记**！底部的 `保存失败` 仅以极淡灰色 `.bsim-note` 小字渲染（非 `.bsim-state--error` 警示框），既未回滚到已落盘的 `auto`，也没有「重试」按钮。
  3. 同样，当 `GET /bizsim/run-settings` 返回 `HTTP 500` 时，`SettingsTab` 展示 `暂时读不到设置，请稍后重试`，但页面上没有任何重试按钮（`hasRetryButton: false`）。

## 根因

- **Trigger**：`POST /bizsim/run-settings` 返回 4xx/5xx 或网络错误（或 `GET /bizsim/run-settings` 持续失败耗尽 2 次快速自动重试）。
- **Mechanism**：`settings.mjs`（`saveSettings`）在发出 `fetch` 前预先执行 `current.settings = next`，在 `.catch()` 中仅设置 `current.saveError = error.message`，**未将 `current.settings` 回滚到 `current.persisted`**（且未区分草稿态与落盘态）；`surfaces/settings.mjs`（`SettingsTab`）把 `view.saveError` 渲染在普通 `<p className="bsim-note">` 中，既不渲染错误警示样式也未在读取/保存失败分支提供重试按钮。
- **Boundary**：保存成功（HTTP 200）后正常更新 `persisted` 与勾选态并展示「已保存」；`custom` 空文本草稿未发起 POST 时仍保持当前输入框可见以便用户补写。
- **Falsifier**：拦截 `POST /bizsim/run-settings` 返回 HTTP 500 后点击 `pace="slow"`：修复前 `pace="slow"` 保持 `aria-checked="true"` 且带 `✓`，无错误样式与重试按钮；修复后界面显式以错误态提示失败并回滚至 `persisted`（或标记未保存并提供一键重试按钮），`GET` 失败页提供手动重试按钮。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`，确认 `runtime/default-bsim-workspace/runs/_run-settings.json` 为 `"pace": "auto"`。
2. 在浏览器打开 dev GUI → 切到右栏 `BizSim Cockpit` → `设置`。
3. 拦截 `POST /bizsim/run-settings` 返回 `HTTP 500`，点击 `慢（尽调）` 卡片。
4. 检查 DOM 与磁盘：磁盘仍为 `"pace": "auto"`，而 `button[data-field="pace"][data-value="slow"]` 的 `aria-checked` 为 `"true"` 且渲染 `✓`，无 `.bsim-state--error` 与重试按钮。

## 本该红的检查

- **断言 / 故障注入缺口**：`tests/contracts/cockpit-settings*.spec.mjs` 仅验证 `SettingsEntry` 在 `saveError` 后退回裸文案，未断言 `SettingsTab` 单选卡片在保存失败后的勾选态回滚及重试恢复入口。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`POST /bizsim/run-settings` 失败时 `SettingsTab` 回滚/清除虚假勾选态并展示错误警示与重试入口，`GET` 失败同样提供重试按钮）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/settings.mjs`
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`

---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-562: 只读查看未就绪历史案件时，右栏简报仍渲染「带到对话去补齐」并向只读会话写入提问草稿

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Blank historical case viewer shows read-only handoff banner instead of active progress steps" / "Case session binding, viewer retirement, and new-case entry stay isolated"）规定空白只读历史查看器会话仅用于只读浏览，不应诱导用户在只读查看器中继续对话/改写其他会话归属的案件。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 在 `案件`（`Cases`）中点击已挂接他人会话但尚未产出简报的案件 `case-notready`（`state.json` 归属 `session-790f9aaa-...`）的 `打开` 按钮，以 `mode: 'view'` 进入空白只读查看器会话。
  2. 中央 `CaseProgressDock` 显示只读横幅：「只读查看历史案件 case-notready — 右侧可浏览决策简报与过程；如需开始新推演请点击「开启全新商业推演」」。
  3. 但同时自动展开的右侧栏 `BizSim Cockpit` → `简报` 却渲染了主按钮 **「带到对话去补齐」**；点击该按钮直接把「请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。」填入当前只读查看器底部的输入框，直接与同一屏上的「只读查看历史案件」提示自相矛盾，诱导用户在临时 viewer 会话中发送对话。

## 根因

- **Trigger**：从 `Cases` 以空白只读查看器（`session.blank === true` 且通过 `mode: 'view'` 绑定既有案件）打开任意 `readiness.state === 'not_ready'` 的案件。
- **Mechanism**：`surfaces/brief.mjs`（`Brief`）在渲染 `briefNotReady` 时无条件透传 `inputActions: props.inputActions`，未像 `surfaces/ambient.mjs`（`CaseProgressDock`）那样判断当前会话是否为只读空白查看器（`isBlankViewer`），导致 `briefNotReady` 的 `canDraft` 为 `true` 并渲染面向活跃写会话的「带到对话去补齐」主按钮。
- **Boundary**：在真正归属该案件的活跃非空对话会话（`blank === false`）中，`not_ready` 简报仍必须展示「带到对话去补齐」CTA 并写入草稿；`CaseDetailPane`（无 `inputActions`）继续不渲染该按钮。
- **Falsifier**：在真实 dev GUI 从 `Cases` 打开 `case-notready`（空白只读查看器）：修复前右栏出现「带到对话去补齐」按钮且点击后往只读查看器输入框写入推进草稿；修复后只读查看器下的 `briefNotReady` 不暴露写意图草稿 CTA（或明确引导回原会话/开启新推演）。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`（工作区含 `runtime/default-bsim-workspace/runs/case-notready`）。
2. 在浏览器进入左侧栏 `案件`，点击 `case-notready` 的 `打开` 按钮。
3. 观察中间出现 `只读查看历史案件 case-notready` 只读横幅，右侧栏同时出现蓝色主按钮 `带到对话去补齐`。
4. 点击 `带到对话去补齐`，确认下方只读查看器的输入框被写入 `请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。`。

## 本该红的检查

- **断言 / 场景缺口**：`tests/contracts/cockpit-documents.spec.mjs` 未测试「空白只读查看器 + `not_ready` 简报」组合场景下的 CTA 隔离。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（空白只读历史案件查看器中 `Brief` 的 `briefNotReady` 不向只读会话暴露 `带到对话去补齐` 草稿 CTA）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`

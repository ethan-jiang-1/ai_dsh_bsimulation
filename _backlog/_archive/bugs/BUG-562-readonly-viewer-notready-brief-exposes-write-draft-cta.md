---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-readonly-case-viewer-and-studio-access
family: none
review: agent
reviewed: 2026-12-05
reviewer: agent
review_note: backlog:prove-red BUG-562-readonly-viewer-notready-brief-exposes-write-draft-cta RED then GREEN (2026-12-05-fix-readonly-case-viewer-and-studio-access)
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

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Blank historical case viewer shows read-only handoff banner instead of active progress steps + Case session binding, viewer retirement, and new-case entry stay isolated；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-548`, `BUG-549`, `BUG-556`, `BUG-566`, `BUG-570`
- 说明: 与 `BUG-549` 共处空白只读历史查看器（`isBlankViewer`）边界，统一对齐只读查看器的只读操作面。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: BUG-562: blank read-only viewer suppresses brief.askInChat write CTA on not_ready brief while preserving it on active non-blank sessions

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-562: blank read-only viewer suppresses brief.askInChat write CTA on not_ready brief while preserving it on active non-blank sessions" tests/contracts/cockpit-client.spec.mjs` -> `AssertionError: blank read-only viewer must suppress write-intent askInChat button`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-562-readonly-viewer-notready-brief-exposes-write-draft-cta`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -45,7 +45,7 @@ function objectRows(value) {
       });
       if (humanItems.length === 0) humanItems.push('brief.missingOther');
       var phase = p.run && p.run.phase ? tr(t, 'phase.' + p.run.phase, p.run.phase) : null;
-      var canDraft = !props.readonly && Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
+      var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
       return React.createElement(StateBox, null,
         React.createElement('div', { className: 'bsim-notready-head' },
           React.createElement('strong', null, tr(t, 'brief.notReady')),
@@ -189,7 +189,7 @@
           React.createElement('div', null, tr(t, 'brief.legacy')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (!p.readiness || p.readiness.state === 'not_ready') {
-        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, readonly: isBlankViewer, inputActions: isBlankViewer ? null : props.inputActions });
+        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, inputActions: props.inputActions });
       } else {
         body = briefDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, onOpenDecision: props.onOpenDecision });
       }
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`

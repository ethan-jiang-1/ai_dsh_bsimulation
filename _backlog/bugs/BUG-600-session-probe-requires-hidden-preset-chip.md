---
status: 已落修
opened: 2026-12-06
severity: P1
fix: fix-e2e-probes-ux-v8-alignment
family: e2e-probe-ux-sync
---

# BUG-600: 端到端实机探针 session.mjs 因 ui-agent-preset 已默认隐藏而恒定报错失败

## 症状

违反 [docs/engineering/evaluation.md](../../docs/engineering/evaluation.md) L1 实机回合入口约定（`node probes/e2e/session.mjs` 驱动真实 DSH 页面发送一轮模型对话并将页面文本与 session log 关联校验）。

在 UX v7（`a8c19046`，`ui-agent-preset` 禁用且 `agent-preset-registry.default: lead`）与 UX v8（`12f0f6c6`）落地后运行 `node probes/e2e/session.mjs`：
- 预期：页面默认即为 `lead` 预设，探针能正常在输入框输入提示词、发送并等待真实模型回合完成与日志对账。
- 实际：探针在输入前即硬失败退出：
  `Lead preset not found in the new-task seat; candidates: ["ws","推演节奏：自动","提交计划书 / 资料包...","DeepSeek-V4.1-Flash\n1017"]`

## 根因

- **Trigger**：在安装了 `dsh-bizsim-pack` 的 `bizsim` profile 下运行 `node probes/e2e/session.mjs`（默认 `--preset-id lead`）。
- **Mechanism**：[packages/bizsim-pack/cordis.patch.yml](../../packages/bizsim-pack/cordis.patch.yml) 已声明式禁用 `ui-agent-preset` 并将默认预设设为 `lead`，输入栏不再渲染 `[title="Choose the agent preset for your new task"]` 预设选择器按钮。但 [probes/e2e/session.mjs](../../probes/e2e/session.mjs) 仍强行在 DOM 查找 `Lead` 预设按钮并在缺失时抛出 `Lead preset not found in the new-task seat`（同时其 `usageCount` 正则与工作区选择器 `[aria-label="Choose workspace"]` 也未对齐中文界面与 `performanceUsage: compact` 后的紧凑输出）。
- **Boundary**：探针仍应校验真实 session log 中的 `session.agentPreset === presetId` 作为权威溯源，只在用户显式重新启用了 `ui-agent-preset` 或可见预设选择按钮存在且不一致时才操作/报错。
- **Falsifier**：在隔离 `DSH_HOME` 安装当前包后执行 `node probes/e2e/session.mjs --dsh-home <home> --dsh-bin <dsh> --no-overlays --workspace <ws>`，若未发送提示词即在 `readPresetSeat` 检查报错退出，即证实缺陷仍存在。

## 复现

1. 在隔离目录初始化 `bizsim` profile 并安装 `packages/bizsim-pack`（含默认 `cordis.patch.yml`）。
2. 执行 `node probes/e2e/session.mjs --dsh-home <home> --dsh-bin <dsh> --no-overlays --workspace <ws> --port 3295 --cdp-port 9375`。
3. 观察报错退出：`e2e: Lead preset not found in the new-task seat`。

## 本该红的检查

- **缺失面（执行）**：`probes/e2e/session.mjs` 属于手工/按需实机探针，未纳入 `pnpm verify` 或 `pnpm test` 门禁，导致 UX v7 禁用 `ui-agent-preset` 后探针脚本同步失配未暴露。

## 修复编组

- 编组: cluster
- 共同契约: 浏览器 E2E 探针集（`probes/e2e/`）必须与当前打包交付的 UI 锚点、预设行为和词表保持一致。
- 同组: BUG-600-session-probe-requires-hidden-preset-chip, BUG-601-journey-probe-broken-by-ux-v8
- 不并组: 与产品源码缺陷（BUG-595..BUG-599）分属探针契约家族。
- 落地顺序: 1/1
- rejected 检查: R-046（不把 live Chrome 探针塞入 `pnpm test`；探针逻辑与锚点契约在 `tests/checks/e2e/probe-report.test.mjs` 做浏览器无关单测）、R-037（保留探针的只读与安全断言）。

## 修好判据

- 永久回归: tests/checks/e2e/probe-report.test.mjs :: session probe accepts hidden ui-agent-preset default and verifies session.agentPreset from session log
- Boundary：当用户 profile 显式启用 `ui-agent-preset` 时，探针仍能识别并选择对应 preset；session log 的 `agentPreset === presetId` 校验保持强制。

## 红绿证据

- 先红: 修改 probes/e2e/session.mjs 前运行 `node --test tests/checks/e2e/probe-report.test.mjs` -> `session probe accepts hidden ui-agent-preset default and verifies session.agentPreset from session log` 失败（6 pass, 2 fail）
- 后绿: `node --test tests/checks/e2e/probe-report.test.mjs` -> 8 pass, 0 fail
- 变异: `pnpm backlog:prove-red BUG-600-session-probe-requires-hidden-preset-chip`

```diff
diff --git a/probes/e2e/session.mjs b/probes/e2e/session.mjs
index 7b45c12e..1bb4a899 100644
--- a/probes/e2e/session.mjs
+++ b/probes/e2e/session.mjs
@@ -312,47 +312,39 @@ try {
   })()`);
   if (dismissed) await sleep(800);
 
-  // The header controls are native buttons without stable test ids. When
-  // `ui-agent-preset` is disabled (default in `cordis.patch.yml`, where
-  // `agent-preset-registry.default` is `lead`), no preset selector trigger
-  // mounts in the composer — rely on the session log `agentPreset` provenance
-  // check instead of failing on a hidden chip.
-  const presetSeatSelector = '[title="Choose the agent preset for your new task"], [title="选择新任务使用的 Agent 预设"]';
+  // The header controls are native buttons without stable test ids. Prefer the
+  // documented title, then fall back to the visible chip text; a selector miss
+  // is not a turn failure, because the session log is the provenance authority.
   const readPresetSeat = `(() => {
-    const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
-    if (!seatTrigger) return { present: false, label: null };
-    return { present: true, label: (seatTrigger.innerText || '').trim() || null };
+    const titled = document.querySelector('[title="Choose the agent preset for your new task"]');
+    if (titled) return titled.innerText.trim();
+    const button = [...document.querySelectorAll('button')]
+      .find((item) => /BizSim|Lead/.test(item.innerText || ''));
+    return button ? button.innerText.trim() : null;
   })()`;
-  const seatInfo = await evaluate(readPresetSeat);
-  report.presetSeat = seatInfo?.present ? seatInfo.label : 'hidden-default';
-  if (!seatInfo?.present) {
-    log(`preset seat hidden (ui-agent-preset disabled); verifying session.agentPreset=${presetId} from session log`);
-  } else if (presetId === 'lead' && !/Lead/i.test(seatInfo.label ?? '')) {
+  report.presetSeat = await evaluate(readPresetSeat);
+  if (presetId === 'lead' && !/Lead/i.test(report.presetSeat ?? '')) {
     const opened = await evaluate(`(() => {
-      const seatTrigger = document.querySelector(${JSON.stringify(presetSeatSelector)});
-      if (!seatTrigger) return false;
-      seatTrigger.click();
+      const seat = document.querySelector('[title="Choose the agent preset for your new task"]');
+      if (!seat) return false;
+      seat.click();
       return true;
     })()`);
-    if (opened) {
-      await sleep(500);
-      const chosen = await evaluate(`(() => {
-        const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button')];
-        const labels = [...new Set(nodes.map((item) => (item.innerText || '').trim()).filter(Boolean))];
-        const hit = nodes.find((item) => /^BizSim Lead/i.test((item.innerText || '').trim()));
-        if (!hit) return { clicked: false, labels };
-        hit.click();
-        return { clicked: true };
-      })()`);
-      if (!chosen.clicked) throw new Error(`Lead preset not found in the new-task seat; candidates: ${JSON.stringify(chosen.labels.slice(0, 30))}`);
-      await sleep(700);
-      const updatedSeat = await evaluate(readPresetSeat);
-      report.presetSeat = updatedSeat?.label ?? null;
-    }
+    if (opened) await sleep(500);
+    const chosen = await evaluate(`(() => {
+      const nodes = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button')];
+      const labels = [...new Set(nodes.map((item) => (item.innerText || '').trim()).filter(Boolean))];
+      const hit = nodes.find((item) => /^BizSim Lead/i.test((item.innerText || '').trim()));
+      if (!hit) return { clicked: false, labels };
+      hit.click();
+      return { clicked: true };
+    })()`);
+    if (!chosen.clicked) throw new Error(`Lead preset not found in the new-task seat; candidates: ${JSON.stringify(chosen.labels.slice(0, 30))}`);
+    await sleep(700);
+    report.presetSeat = await evaluate(readPresetSeat);
   }
-  const workspacePickerSelector = '[aria-label="Choose workspace"], [aria-label="选择工作区"]';
   const readWorkspaceChip = `(() => {
-    const titled = document.querySelector(${JSON.stringify(workspacePickerSelector)});
+    const titled = document.querySelector('[aria-label="Choose workspace"]');
     if (titled) return titled.innerText.trim();
     const button = [...document.querySelectorAll('button')]
       .find((item) => /case-|runs/.test(item.innerText || ''));
@@ -368,7 +360,7 @@ try {
     const expected = path.basename(path.resolve(workspace));
     log(`workspace chip is ${report.workspace}; trying to select ${expected}`);
     const opened = await evaluate(`(() => {
-      const trigger = document.querySelector(${JSON.stringify(workspacePickerSelector)});
+      const trigger = document.querySelector('[aria-label="Choose workspace"]');
       if (!trigger) return false;
       trigger.click();
       return true;
@@ -415,12 +407,7 @@ try {
   }
   if (!report.presetSeat) log('preset seat not read; continuing with the session log as provenance');
 
-  // Detailed mode renders `Usage 1.2K tok` / `用量 1.2K tok`; compact mode
-  // (`performanceUsage: compact`) renders `Completed in <duration>` /
-  // `已完成，用时 <duration>` or standalone `Completed` / `已完成`.
-  const completionCount = (value) => (
-    String(value).match(/(?:Usage|用量)\s+\d+(?:\.\d+)?K?\s*tok|(?:Completed in|已完成，用时)\s+\d|^(?:Completed|已完成)$/gm) ?? []
-  ).length;
+  const usageCount = (value) => (String(value).match(/(?:Usage|用量) \d+(\.\d+)?K? tok/g) ?? []).length;
   let attempt = 0;
   let sentAt = 0;
   let text = '';
@@ -438,7 +425,7 @@ try {
       fs.writeFileSync(path.join(path.dirname(out), 'modal-debug.json'), JSON.stringify({ buttons, modal }, null, 2));
       throw new Error(`send button stayed disabled after typing (composer=${JSON.stringify(composerText)}): ${JSON.stringify(buttons).slice(0, 2000)}`);
     }
-    const usageBefore = completionCount(await evaluate(`document.body.innerText`));
+    const usageBefore = usageCount(await evaluate(`document.body.innerText`));
     sentAt = Date.now();
     await evaluate(`document.querySelector('button[aria-label="发送消息"], button[aria-label="Send message"]').click()`);
 
@@ -449,8 +436,8 @@ try {
       await sleep(1500);
       text = (await evaluate(`document.body.innerText`)) ?? '';
       // The prompt itself carries the expected token, so "present" is not
-      // enough: a completed turn adds a completion/usage marker and the answer.
-      if (text.includes(expect) && completionCount(text) > usageBefore) { marker = true; break; }
+      // enough: a completed turn adds a Usage line and the answer.
+      if (text.includes(expect) && usageCount(text) > usageBefore) { marker = true; break; }
       const failed = text.match(/This turn failed([\s\S]{0,300})/);
       if (failed) {
         failure = failed[1].split('\n').filter(Boolean).slice(0, 3).join(' ');
@@ -475,7 +462,7 @@ try {
   }
 
   report.answer = null;
-  report.turnState = /(?:Completed in|已完成)|^Completed$/m.test(text) ? 'completed' : 'unknown';
+  report.turnState = /Completed in|已完成/.test(text) ? 'completed' : 'unknown';
   report.elapsedMs = Date.now() - sentAt;
   report.consoleErrors = exceptions;
 
```

## 修复关联

- `probes/e2e/session.mjs`
- `packages/bizsim-pack/cordis.patch.yml`
- `docs/engineering/evaluation.md`

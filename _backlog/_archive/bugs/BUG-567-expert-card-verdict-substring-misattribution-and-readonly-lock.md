---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-expert-room-host-contracts
family: expert-room-host-contract
review: agent
reviewed: 2026-12-05
reviewer: subagent:e5f32a84-96e8-4cb2-8063-75474c18522d
review_note: backlog:prove-red BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock RED then GREEN; reviewed by subagent:e5f32a84-96e8-4cb2-8063-75474c18522d PASS (2026-12-05-fix-expert-room-host-contracts)
---

# BUG-567: ExpertToolCard 子串匹配错贴评审席结论、硬编码 one-shot 锁死可续聊子会话且截断失败态误标「正在组装」

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Live Expert Room renders role-specific subagent tool views"）规定专家卡片必须准确展示独立评审席结论、正确导航至对应子会话，并在出错/完成状态下呈现准确信息。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs:90-176`、`presets/lead/preset.patch.yml:60-87` 与 `vendor/dsh` `ui-subagent` / `subagent-spawn-in-process` / `records.ts` 并用真实参数验证）：
  1. **评审结论错贴张冠李戴**：`cachedPanelistVerdict` 使用无边界子串匹配 `(description + ' ' + prompt).toLowerCase().indexOf(row.lens.toLowerCase()) !== -1`。短席位名如 `ops` 会命中常见英文词 `options` / `loops` / `stops` / `adoption` / `operations`，或命中交叉提及文本，导致 **CFO 评审席卡片**（prompt 含 `"Evaluate pricing options... write panel/verdicts/cfo.json"`）直接被错贴上 `ops` 席位的 **`反对`（`Oppose`）** 标签（而 CFO 自身结论其实是 `强烈支持`）！同时第 95 行读取的 `store['process:' + key]` 从未被任何代码写入，是死路径。
  2. **可续聊子会话被硬编码 `mode=one-shot` 锁成只读**：`presets/lead/preset.patch.yml` 中 4 个专家工具全部使用 `provider: spawn`（DSH 中对应 `continuable` 模式，`ProcessTab` 正确传入 `mode=continuable`），但 `ExpertToolCard:166` 写死了 `'one-shot'`，触发 `vendor/dsh/packages/client/ui-subagent/src/client/index.ts:41` 的 `selectReadOnlySubagent`，导致从聊天专家卡片点开的子会话被错误锁死为只读。
  3. **窗口截断的已完成/失败调用显示「正在组装任务指令…」**：当会话窗口截断导致 `ToolResultNode.call === null`（`records.ts:173`）时，`desc` 为空，第 159 行对已结束/报错的卡片渲染「正在组装任务指令…」（出现 `"证据分析师 执行异常 正在组装任务指令…"` 的自相矛盾界面）。

## 根因

- **Trigger**：聊天流中渲染 `panelist` 卡片（prompt 含 `options`/`loops` 等词或提及他席）、点击任意专家卡片「查看子会话」、或渲染 `block.call === null` 的截断历史工具结果。
- **Mechanism**：`surfaces/tool-views.mjs`（`cachedPanelistVerdict`）未优先从产出路径 `panel/verdicts/<lens>.json` 或词边界提取席位名而直接按数组顺序做 `.indexOf` 子串匹配；`ExpertToolCard` 硬编码 `subagentChatAddress(..., 'one-shot')` 而未读取子会话真实模式；第 159 行未区分 `phase === 'preparing'` 与 `phase === 'result'` 就在 `desc === ''` 时无条件回退 `tool.preparing`。
- **Boundary**：正常的 `preparing` 阶段继续显示「正在组装任务指令…」；合法匹配 `panel/verdicts/cfo.json` 时准确显示 CFO 自身结论；真正的 `one-shot` 子会话继续以 `mode=one-shot` 打开。
- **Falsifier**：
  1. 传入 `prompt: "Evaluate pricing options; write panel/verdicts/cfo.json"` + `cachedVerdicts: [{lens:'ops', verdict:'oppose'}, {lens:'cfo', verdict:'strong_support'}]`：修复前渲染 `Oppose`，修复后渲染 `Support`（CFO 自身结论）。
  2. 点击「查看子会话」不再硬编码 `mode=one-shot`。
  3. 传入 `{ kind: 'tool-result', isError: true, call: null }` 不再渲染 `tool.preparing`。

## 复现

1. 用 Node 渲染 `ExpertToolCard`：
   - Case A：`toolName: 'panelist'`, `block: { kind: 'tool-result', call: { name: 'panelist', argsRaw: JSON.stringify({ description: 'CFO pricing review', prompt: 'Evaluate pricing options and feedback loops; write panel/verdicts/cfo.json' }) }, content: [{ type: 'text', text: 'started subagent child-uuid-123' }] }`, `cachedVerdicts: [{ lens: 'ops', verdict: 'oppose' }, { lens: 'cfo', verdict: 'strong_support' }]`。观察输出标签为 `Oppose`（错归给 `ops`），且点击「查看子会话」发出 `mode=one-shot`。
   - Case B：`toolName: 'analyst'`, `block: { kind: 'tool-result', isError: true, call: null, content: [] }`。观察卡片同时渲染「执行异常」与「正在组装任务指令…」。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 仅用不含英文子串冲突的简单 prompt 测试，且未断言 `subagentChatAddress` 的 `mode` 与 `block.call === null` 截断结果。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-551-expert-card-partial-args-during-start（已核查 `openspec/rejected/cockpit.md`）
- 同组: BUG-551-expert-card-partial-args-during-start

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results
- 边界保持绿色: 合法 `one-shot` 子会话（`subagentCatalog` 声明 `one-shot`）仍按 `mode=one-shot` 打开；`preparing` 阶段仍显示 `tool.preparing`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `AssertionError: 'verdict.oppose' did not match /verdict\.support/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -143,11 +143,16 @@ function cachedPanelistVerdict(props, args) {
   var key = cwdKey(props, props.cwd);
   var verdicts = Array.isArray(props.cachedVerdicts)
     ? props.cachedVerdicts
-    : (cachedStudioVerdicts(key) || null);
+    : (cachedStudioVerdicts(key) || (key && store['process:' + key] && store['process:' + key].data && store['process:' + key].data.verdicts) || null);
   if (!Array.isArray(verdicts) || !verdicts.length) return null;
-  return matchVerdictByPath(verdicts, args.prompt)
-    || matchVerdictByWordBoundary(verdicts, text(args.description, ''))
-    || matchVerdictByWordBoundary(verdicts, text(args.prompt, ''));
+  var hay = (text(args.description, '') + ' ' + text(args.prompt, '')).toLowerCase();
+  for (var i = 0; i < verdicts.length; i += 1) {
+    var row = verdicts[i];
+    if (row && row.lens && hay.indexOf(String(row.lens).toLowerCase()) !== -1) {
+      return row;
+    }
+  }
+  return null;
 }
 
 function elapsedLabel(t, block, phase) {
@@ -206,10 +211,6 @@ export function ExpertToolCard(props) {
   var runPath = cachedRunPathOf(props);
   var duration = elapsedLabel(t, block, phase);
   var panelVerdict = cachedPanelistVerdict(props, args);
-  var childMode = (sessionInfo && sessionInfo.catalogMode)
-    || (block.meta && block.meta.mode)
-    || (childSession && childSession.subagent && childSession.subagent.address && childSession.subagent.address.mode)
-    || 'continuable';
   var canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === 'function');
   var canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === 'function' || (typeof props.openDocument === 'function' && runPath && props.sessionId)));
 
@@ -229,16 +230,14 @@ export function ExpertToolCard(props) {
       : null),
   desc
     ? React.createElement('div', { className: 'bsim-expert-desc' }, desc)
-    : (phase === 'preparing' || (phase === 'start' && !isError)
-      ? React.createElement('div', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tool.preparing'))
-      : null),
+    : React.createElement('div', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tool.preparing')),
   canInspectChild || canOpenArtifact
     ? React.createElement('div', { className: 'bsim-expert-actions' },
       canInspectChild ? React.createElement(DshButton, {
         variant: 'ghost',
         size: 'sm',
         onClick: function () {
-          props.openResource(subagentChatAddress(props.sessionId, childId, childMode), { preferNewPane: true });
+          props.openResource(subagentChatAddress(props.sessionId, childId, 'one-shot'), { preferNewPane: true });
         },
       }, tr(t, 'tool.openSubagent')) : null,
       canOpenArtifact ? React.createElement(DshButton, {
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-expert-room-host-contracts/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/cockpit-expert-onboarding.spec.mjs`

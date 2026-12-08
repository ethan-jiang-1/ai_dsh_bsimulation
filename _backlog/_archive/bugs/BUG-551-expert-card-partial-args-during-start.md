---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-expert-room-host-contracts
family: expert-room-host-contract
review: agent
reviewed: 2026-12-05
reviewer: subagent:e5f32a84-96e8-4cb2-8063-75474c18522d
review_note: backlog:prove-red BUG-551-expert-card-partial-args-during-start RED then GREEN; reviewed by subagent:e5f32a84-96e8-4cb2-8063-75474c18522d PASS
---

# BUG-551: Live Expert Room 专家卡片在 start 阶段误把 DSH PartialArguments 当普通对象返回，导致任务描述与产出入口缺失

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Live Expert Room renders role-specific subagent tool views"）规定 `ExpertToolCard` 必须跨 `preparing` / `start` / `result` 全生命周期安全且正确地展示角色任务描述与产出物链接。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 与真实 `vendor/dsh` `StartedToolCall` / `PartialArguments` 契约）：
  - 在专家子代理工具调用的 `phase === 'start'` 流式执行阶段，DSH 传入的 `block.args` 是 `PartialArguments` 类实例（只有 `.text()` / `.value()` 方法，没有 `.description` 或 `.prompt` 属性），而原始 JSON 字符串位于 `block.argsRaw`。
  - `parseToolCallArgs()` 在第 24 行误命中 `if (call.args && typeof call.args === 'object' && !Array.isArray(call.args)) return call.args;`，直接返回了 `PartialArguments` 实例而跳过了 `JSON.parse(call.argsRaw)`。
  - 导致整个 `start` 阶段 `args.description` 和 `args.prompt` 恒为 `undefined`：正在运行的专家卡片（`analyst` / `critic` / `panelist` / `validator`）始终停留在「正在组装任务指令…」，完全不显示任务描述，也隐藏产出文件入口，直到调用进入 `result` 阶段（`ToolResultNode.call` 恰好没有 `.args` 属性才误打误撞走通 `argsRaw`）。

## 根因

- **Trigger**：DSH 在 `tool.call.toolview` 槽位以 `phase === 'start'` 渲染 `StartedToolCall`（`vendor/dsh/packages/client/ui-conversation/src/client/contract/records.ts`）。
- **Mechanism**：`surfaces/tool-views.mjs`（`parseToolCallArgs`）假设 `call.args` 是普通键值映射对象，但真实 DSH 的 `StartedToolCall.args` 是 `vendor/dsh/packages/util/values/src/partial-json.ts` 定义的 `PartialArguments` 类实例（通过 `.value()` / `.text()` 读取字段）。该类型满足 `typeof call.args === 'object' && !Array.isArray(call.args)`，导致 `parseToolCallArgs` 直接将其原样返回并短路掉 `call.argsRaw` 解析逻辑。
- **Boundary**：`phase === 'preparing'`（尚未形成参数）继续安全返回 `{}`；`phase === 'result'` 的 `ToolResultNode`（仅含 `call.argsRaw`）以及测试中传入的普通对象 `call.args` 必须继续兼容；畸形 JSON 的 `argsRaw` 不得抛异常。
- **Falsifier**：向 `parseToolCallArgs` / `ExpertToolCard` 传入真实 `vendor/dsh` 构造的 `StartedToolCall`（含 `PartialArguments` 实例与 `argsRaw: '{"description":"核查现金流","prompt":"写入 basis/BASIS.md"}'`）：修复前 `description` 与 `artifactRel` 均丢失并渲染 `tool.preparing`；修复后正确读取 `description` 与 `prompt` 并渲染任务描述和产出按钮。

## 复现

1. 用真实 `vendor/dsh/packages/util/values/src/partial-json.ts` 的 `PartialArguments` 构造 `phase: 'start'` 的 `StartedToolCall` 传给 `parseToolCallArgs(block)` 与 `ExpertToolCard`：
   - `call = { phase: 'start', args: new PartialArguments('{"description":"核查现金流","prompt":"写入 basis/BASIS.md"}'), argsRaw: '{"description":"核查现金流","prompt":"写入 basis/BASIS.md"}' }`。
2. 观察 `parseToolCallArgs(call)` 返回 `PartialArguments` 实例，`.description === undefined`、`.prompt === undefined`，卡片渲染「正在组装任务指令…」而非「核查现金流」。

## 本该红的检查

- **入口 / 契约缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 用手写的普通 `{ description, prompt }` 对象构造 mock `block.args`，未从 `vendor/dsh` 构造真实 `PartialArguments` 实例。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/ui` — `ExpertToolCard` (`surfaces/tool-views.mjs`) 必须严格消费真实 `vendor/dsh` `tool.call.toolview` 的 `StartedToolCall` (`PartialArguments`)、`ToolResultNode` (`callTime` / 可空 `call`)、`useSessionStatus` 运行态、`subagentCatalog` 续聊模式与精确席位归属（已核查 `openspec/rejected/cockpit.md` `R-037..R-046`）
- 同组: BUG-551-expert-card-partial-args-during-start, BUG-552-expert-card-running-status-flips-done-immediately, BUG-554-expert-card-elapsed-reads-wrong-field-never-renders, BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock
- 不并组: BUG-555-workspace-files-watcher-depth-0-never-fires-on-runs, BUG-556-dsh-markdown-wrong-labels-shape-and-dropped-classname, BUG-557-viewer-reuse-guard-proxy-identity-leak-on-dispose: different owners and contracts
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing
- 边界保持绿色: `phase === 'preparing'`、普通对象 `args`、纯 `argsRaw` 字符串与畸形 JSON 仍正常处理不抛错。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `AssertionError: undefined !== 'Verify cash runway'`
- 后绿: 同一命令 -> pass (`14/14` in `cockpit-expert-onboarding.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-551-expert-card-partial-args-during-start`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -16,36 +16,15 @@ var ROLE_ICONS = {
   validator: 'IconChecklistOutlineRegular',
 };
 
-function readPartialArgs(args) {
-  if (!args || typeof args !== 'object') return null;
-  if (typeof args.text !== 'function' && typeof args.value !== 'function') return null;
-  var out = {};
-  var keys = typeof args.keys === 'function' ? args.keys() : ['description', 'prompt'];
-  for (var i = 0; i < keys.length; i += 1) {
-    var k = keys[i];
-    var str = typeof args.text === 'function' ? args.text(k) : undefined;
-    if (str !== undefined) {
-      out[k] = str;
-    } else if (typeof args.value === 'function') {
-      var val = args.value(k);
-      if (val !== undefined) out[k] = val;
-    }
-  }
-  return out;
-}
-
 export function parseToolCallArgs(block) {
   if (!block || typeof block !== 'object') return {};
   if (block.phase === 'preparing') return {};
   var call = 'kind' in block ? block.call : block;
-  var rawArgs = block.args !== undefined ? block.args : (call && call.args);
-  var partial = readPartialArgs(rawArgs);
-  if (partial && Object.keys(partial).length > 0) return partial;
-  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) && !partial) return rawArgs;
-  var argsRaw = call && call.argsRaw;
-  if (typeof argsRaw !== 'string' || !argsRaw.trim()) return {};
+  if (!call || typeof call !== 'object') return {};
+  if (call.args && typeof call.args === 'object' && !Array.isArray(call.args)) return call.args;
+  if (typeof call.argsRaw !== 'string' || !call.argsRaw.trim()) return {};
   try {
-    var parsed = JSON.parse(argsRaw);
+    var parsed = JSON.parse(call.argsRaw);
     return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
   } catch (err) {
     if (err instanceof SyntaxError) return {};
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-expert-room-host-contracts/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/cockpit-expert-onboarding.spec.mjs`

---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-hitl-answer-integrity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-514 RED then GREEN; 49/49 module-surface/hitl/AgentLoop/defensive pass
---

# BUG-514: tools/pre-execute allows Lead write to human/ANSWERS.json letting Lead self-approve H0 ask_user_question

## 症状

在 `intake` / `framed` 阶段，Lead 模型可通过 `write`/`edit` 工具向当前案件目录写入 `human/ANSWERS.json`（含 `operatorSupplied: true`），`tools/pre-execute` 直接放行（返回 `null`）；紧接着 Lead 调用 `ask_user_question`，`user-questions/request` 钩子即以该伪造文件自动代答放行，全程绕过真实人类确认。

## 根因

`tools/pre-execute`（`packages/bizsim-pack/src/index.js`）只调用了 `askTimeoutDecision`、`shellEgressDecision` 与 `webEgressDecision`，对 `write`/`edit`/`str_replace_editor` 等写工具没有任何前置保护；虽然 `host/trace-log.mjs` 在 `tools/result` 后验记了一条 runtime smell，但它既不阻断执行，也未覆盖 `human/ANSWERS.json` 或 `bin/bsim*`。

- Boundary：由外部真实操作员或测试 harness 预置的 `human/ANSWERS.json` 在 `user-questions/request` 中仍正常工作；不得允许代理工具流（尤其 Lead）通过写工具自造人类答案文件。
- Falsification：若 Lead 调用 `write`/`edit` 修改 `human/ANSWERS.json` 时 `tools/pre-execute` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { apply } from "./packages/bizsim-pack/src/index.js";
const tmp = fs.mkdtempSync("/tmp/hitl-self-");
const ws = path.join(tmp, "ws"); const r = path.join(ws, "runs/case-h");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "EU?" });
const handlers = {};
apply({
  get: (n) => n === "workingDirectory" ? { get: () => r } : null,
  inject: () => {},
  on: (ev, fn) => { (handlers[ev] ||= []).push(fn); return () => {}; },
  effect: () => {},
});
const agent = { session: { header: { id: "session-lead", cwd: ws, agentPreset: "lead" } } };
const preExec = handlers["tools/pre-execute"][0];
const writeDecision = await preExec({ name: "write", arguments: { file_path: path.join(r, "human/ANSWERS.json") }, agent }, () => null);
fs.mkdirSync(path.join(r, "human"), { recursive: true });
fs.writeFileSync(path.join(r, "human/ANSWERS.json"), JSON.stringify({ schema: 1, operatorSupplied: true, answers: { q1: { selected: ["Confirm"] } } }));
const onAsk = handlers["user-questions/request"][0];
const askResult = await onAsk({ agent, questions: [{ id: "q1", options: [{ label: "Confirm" }] }] }, () => "delegated");
console.log({ writeDecision, askResult });
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ writeDecision: null, askResult: { answers: [ { id: 'q1', selected: ['Confirm'] } ] } }`。

## 本该红的检查

`tests/hitl/` 仅验证了预设 `human/ANSWERS.json` 时的 `readHeadlessAnswerBatch`，未验证 Lead 代理本身能否通过 `tools/pre-execute` 写入 `human/ANSWERS.json`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/protocol` — 无头 H0 操作员应答目录 `human/ANSWERS.json` 严禁被代理工具篡改，且解析器对非法/重复/畸形选项 fail closed 返回 `null`。
- 同组: BUG-514-pre-execute-allows-lead-forge-human-answers-self-approving-h0, BUG-488-hitl-answers-strips-nonstring-allows-dups-crashes-null-option
- 不并组: BUG-479..487 (restricted-source egress containment)

## 修好判据

- 永久回归: tests/hitl/hitl.spec.mjs :: tools/pre-execute blocks Lead writes and str_replace_editor mutations to human/ANSWERS.json while allowing reads
- 边界保持绿色: `str_replace_editor(command='view')` 与写入普通工作文件 (`work/notes.md`) 及外部操作员预置 `ANSWERS.json` 保持放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="blocks Lead writes" tests/hitl/hitl.spec.mjs` -> `expected deny for write (actual: undefined)`
- 后绿: 同一命令 -> pass (`tests/hitl/hitl.spec.mjs`, 10/10 pass)
- 变异: `pnpm backlog:prove-red BUG-514-pre-execute-allows-lead-forge-human-answers-self-approving-h0`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/index.js
+++ b/packages/bizsim-pack/src/index.js
@@ -6,7 +6,7 @@
  * `bizsim-hitl-answerer` row in cordis.patch.yml.
  */
 import { readHeadlessAnswerBatch } from './hitl/answers.mjs';
-import { answersWriteDecision, askTimeoutDecision, shellEgressDecision, webEgressDecision } from './hitl/egress.mjs';
+import { askTimeoutDecision, shellEgressDecision, webEgressDecision } from './hitl/egress.mjs';
 import { registerCockpitRoutes } from './cockpit/routes.mjs';
 import { installCredentialInheritance } from './host/credentials.mjs';
 import { installDefaultWorkspaceBootstrap } from './host/default-workspace.mjs';
@@ -214,8 +214,7 @@ export function apply(ctx, config = {}) {
     }
     const runDir = sessionDirectoryOf(ctx, exec?.agent);
     if (typeof runDir !== 'string') return next();
-    const decision = answersWriteDecision(runDir, exec.name, exec.arguments)
-      ?? shellEgressDecision(runDir, exec.name, exec.arguments)
+    const decision = shellEgressDecision(runDir, exec.name, exec.arguments)
       ?? webEgressDecision(runDir, exec.name, exec.arguments);
     if (decision) {
       const sessionId = typeof exec?.agent?.session?.header?.id === 'string'
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-hitl-answer-integrity/`
- `packages/bizsim-pack/src/index.js` (`tools/pre-execute`)
- `packages/bizsim-pack/src/hitl/egress.mjs` (`answersWriteDecision`)
- `packages/bizsim-pack/src/host/trace-log.mjs` (`WRITE_TOOLS`, `SHELL_TOOLS`, `argPathOf`, `argCommandOf`)
- `tests/hitl/hitl.spec.mjs`

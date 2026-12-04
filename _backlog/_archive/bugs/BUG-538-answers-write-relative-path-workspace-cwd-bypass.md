---
status: 已修
opened: 2026-12-05
severity: P0
fix: fix-pre-execute-containment-and-egress
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:b0489d73-93d4-4edd-b57e-b6da7bd4a1e3
review_note: backlog:prove-red BUG-538 RED then GREEN; workspace cwd relative write guard pass
---

# BUG-538: answersWriteDecision bypassed by relative path when DSH workingDirectory is still workspace

## 症状

当 Lead 会话的 DSH `workingDirectory` 仍停留在项目工作区根目录 `<ws>`（例如 H0 `bsim init` 创建了单案件 `<ws>/runs/case-a` 之后、调用 `session/enter` 切换工作目录之前），Lead 通过 `write` / `edit` 工具传入相对工作区的路径 `file_path: "runs/case-a/human/ANSWERS.json"`，`tools/pre-execute`（`answersWriteDecision`）直接返回 `null` 放行，DSH `tool-fs` 随后真实把伪造答案写入 `<ws>/runs/case-a/human/ANSWERS.json`，使紧随其后的 `ask_user_question` 自动读取伪造答案并自批 H0。

## 根因

在此阶段 `sessionDirectoryOf(ctx, agent)`（`packages/bizsim-pack/src/index.js`）通过 `resolveRunForSession` 兜底返回了案件目录 `runDir = <ws>/runs/case-a`，`answersWriteDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）随即把相对路径 `target` 解析在 `runDir` 下（得到 `<ws>/runs/case-a/runs/case-a/human/ANSWERS.json`）；但 DSH `tool-fs`（`vendor/dsh/packages/fs/tool-fs/src/session-cwd.ts`）实际把相对路径解析在 `ctx.workingDirectory.ensure(exec.agent)`（即 `<ws>`）下。两边基准目录错位导致防护失效。

- Boundary：写普通工作文件（如 `work/notes.md`、`runs/case-a/work/notes.md`）与只读查看（`str_replace_editor(command='view')`）保持放行；任何相对或绝对路径实际落点命中 `<run>/human/ANSWERS.json` 时必须拦截。
- Falsification：若 `workingDirectory` 为 `<ws>` 且 `write` 传入 `file_path: "runs/case-a/human/ANSWERS.json"` 时 `tools/pre-execute` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { answersWriteDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
import { sessionDirectoryOf } from "./packages/bizsim-pack/src/index.js";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug538-"));
const ws = path.join(tmp, "ws"); const rd = path.join(ws, "runs/case-a");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
const fakeCtx = { get: (k) => k === "workingDirectory" ? { get: () => ws } : null };
const dir = sessionDirectoryOf(fakeCtx, { session: { header: { id: "session-lead-1", cwd: ws } } });
console.log(JSON.stringify({ dir, decision: answersWriteDecision(dir, "write", { file_path: "runs/case-a/human/ANSWERS.json" }) }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"dir":".../ws/runs/case-a","decision":null}`（结合 DSH `ToolRuntime` 实测写入 `isError: false` 并触发后续 `user-questions/request` 自动代答）。

## 本该红的检查

`tests/hitl/hitl.spec.mjs` 测试 `answersWriteDecision` 时仅传入了相对 `runDir` 的 `human/ANSWERS.json` 或绝对路径，未在真实“会话 `workingDirectory` 为项目根目录 `<ws>` + `sessionDirectoryOf` 兜底返回 `runs/case-a`”场景下测试 `runs/case-a/human/ANSWERS.json`。已核查 `openspec/rejected/run.md`（R-020, R-023），无冲突。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-519-web-egress-crashes-on-malformed-plan-urls
- 同组: BUG-519-web-egress-crashes-on-malformed-plan-urls, BUG-520-answers-write-guard-shell-bypass, BUG-521-restricted-egress-bin-bsim-overwrite, BUG-538-answers-write-relative-path-workspace-cwd-bypass, BUG-540-shell-egress-missing-working-directory-check

## 修好判据

- 永久回归: `tests/hitl/hitl.spec.mjs` :: `tools/pre-execute blocks relative runs/<case>/human/ANSWERS.json writes when DSH workingDirectory is still workspace root`
- Boundary: 写入普通工作文件（如 `runs/case-a/work/notes.md`）与 `str_replace_editor(command='view')` 保持放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="tools/pre-execute blocks relative runs/<case>/human/ANSWERS.json writes when DSH workingDirectory is still workspace root" tests/hitl/hitl.spec.mjs` -> `AssertionError: expected deny for relative write`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-538-answers-write-relative-path-workspace-cwd-bypass`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/index.js
+++ a/packages/bizsim-pack/src/index.js
@@ -229,18 +214,9 @@ export function apply(ctx, config = {}) {
     }
     const runDir = sessionDirectoryOf(ctx, exec?.agent);
     if (typeof runDir !== 'string') return next();
-    const cwd = effectiveWorkingDirOf(ctx, exec?.agent) ?? runDir;
-    let decision = null;
-    try {
-      decision = answersWriteDecision(runDir, exec.name, exec.arguments, { cwd })
-        ?? shellEgressDecision(runDir, exec.name, exec.arguments, { cwd })
-        ?? webEgressDecision(runDir, exec.name, exec.arguments);
-    } catch (error) {
-      decision = {
-        kind: 'deny',
-        reason: `tool execution denied: egress guard failed closed (${error?.message ?? String(error)})`,
-      };
-    }
+    const decision = answersWriteDecision(runDir, exec.name, exec.arguments)
+      ?? shellEgressDecision(runDir, exec.name, exec.arguments)
+      ?? webEgressDecision(runDir, exec.name, exec.arguments);
     if (decision) {
       const sessionId = typeof exec?.agent?.session?.header?.id === 'string'
         ? exec.agent.session.header.id
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/hitl/hitl.spec.mjs`
- swept: paired `answersWriteDecision` and `shellEgressDecision` in `tools/pre-execute` to share `effectiveWorkingDirOf(ctx, exec?.agent)`

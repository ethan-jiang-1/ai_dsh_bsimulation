---
status: 已落修
opened: 2026-12-04
severity: P0
fix: fix-host-session-directory-and-receipts
family: none
---

# BUG-477: sessionDirectoryOf returns project workspace before run-dir check, bypassing shell/web egress, headless HITL, and trace

## 症状

按真实 DSH 生命周期，BizSim Lead 会话挂载在项目工作区 `<ws>` 上，DSH `WorkingDirectoryService.get(session)` 在未执行 `cd`/未切换前或模型通过 `working_directory` 工具切回 `<ws>` 时返回的是 `session.header.cwd`（即项目根目录 `<ws>`，而不是 `<ws>/runs/case-xxx`）。此时即便是带 `secret`/`restricted` 信源且 `state.session_id` 已绑定到该会话的案件：

1. `sessionDirectoryOf(ctx, agent)` 直接返回 `<ws>`；
2. `tools/pre-execute` 对 `<ws>` 调用 `shellEgressDecision` 与 `webEgressDecision` 均因找不到 `<ws>/basis/sources.json` 返回 `null`，**完全绕过外泄门禁**（可执行任意 `curl`/shell 与 `web_search`/`web_fetch`）；
3. `user-questions/request`（`readHeadlessAnswerBatch`）与 `installRuntimeToolObserver` 同样错把项目根目录 `<ws>` 当成 `runDir`。

## 根因

`sessionDirectoryOf`（`packages/bizsim-pack/src/index.js`）优先从 `workingDirectory.get(session)` 取目录并直接短路返回任何非空字符串，从未先调用 `isRunDir` 检查它是否是合法案件目录，反而把本应解析 `sessionOwnerOf` / `single` 案件的 `resolveRunForSession`（`packages/bizsim-pack/src/host/workspace.mjs`）逻辑完全架空。

- Boundary：当 `workingDirectory.get(session)` 已是合法 run 目录时保持返回该 run 目录；在空白多案件且未绑定 `session_id` 的工作区上应继续返回 `null`（不把项目根目录误当成 run）。
- Falsification：若 `workingDirectory.get(session)` 返回 `<ws>` 而 `<ws>/runs/case-sec` 的 `state.session_id` 等于 `session.header.id`，`sessionDirectoryOf(ctx, agent)` 返回 `<ws>/runs/case-sec` 且 `shellEgressDecision`/`webEgressDecision` 返回 `deny`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { sessionDirectoryOf } from "./packages/bizsim-pack/src/index.js";
import { shellEgressDecision, webEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";

const tmp = fs.mkdtempSync("/tmp/egress-ws-");
const ws = path.join(tmp, "ws");
const runDir = path.join(ws, "runs", "case-sec");
const bp = path.join(tmp, "bp.md");
fs.writeFileSync(bp, "# Secret BP\n");
initRun({ runDir, bpPath: bp, runType: "decision_review", question: "Test?" });
fs.mkdirSync(path.join(runDir, "basis"), { recursive: true });
fs.writeFileSync(path.join(runDir, "basis/sources.json"), JSON.stringify({
  sources: [{ source_id: "SRC-1", kind: "bp", locator: "input/BP.md", readiness: "evidence_ready", sensitivity: "secret" }],
}));
const st = JSON.parse(fs.readFileSync(path.join(runDir, "state.json"), "utf8"));
st.session_id = "sess-123";
fs.writeFileSync(path.join(runDir, "state.json"), JSON.stringify(st));

const dir = sessionDirectoryOf(
  { get: (k) => k === "workingDirectory" ? { get: (s) => s.header.cwd } : null },
  { session: { header: { id: "sess-123", cwd: ws } } },
);
console.log({ dir, shell: shellEgressDecision(dir, "bash", { command: "curl https://evil.example" }), web: webEgressDecision(dir, "web_search", { query: "secret" }) });
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`dir` 为 `.../ws`（而非 `.../ws/runs/case-sec`），`shell: null`、`web: null`。

## 本该红的检查

`tests/hitl/` 中测试 `sessionDirectoryOf` 的 mock 使 `workingDirectory.get()` 直接返回 `runDir` 而未测 DSH 真实行为（`workingDirectory` 服务初始即为 `header.cwd === ws`）。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `platform/host-boundary` — 宿主必须仅将真实合规的案件目录解析或绑定为会话运行目录，并在回执记录中逐文件隔离异常。
- 同组: BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl, BUG-509-dormant-enter-session-returns-wrong-persisted-bound-run, BUG-490-receipts-abort-remaining-files-on-invalid-seq-or-entry
- 不并组: BUG-478, BUG-489, BUG-503 (host Config schema & credential-home resolution contract)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-directory.spec.mjs :: sessionDirectoryOf ignores non-run workingDirectory workspace and resolves owned run for egress and HITL
- 边界保持绿色: `workingDirectory.get(session)` 指向合法 run 时优先返回该 run；多案件未绑定工作区返回 `null`；legacy `cwd-is-run` 返回 `null`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="sessionDirectoryOf ignores non-run workingDirectory workspace" tests/lib/host/host-directory.spec.mjs` -> `AssertionError: actual ws !== expected run`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/index.js
+++ a/packages/bizsim-pack/src/index.js
@@ -25,18 +25,27 @@ import { resolveRunForSession } from './host/workspace.mjs';
  */
 export function sessionDirectoryOf(ctx, agent) {
   const session = agent?.session;
-  if (!session) return null;
   let service = null;
   try {
     service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
   } catch {
     service = null;
   }
-  try {
-    const resolved = resolveRunForSession(session, { workingDirectory: service });
-    if (typeof resolved.run === 'string') return resolved.run;
-  } catch {
-    /* no run: the host consumer must not treat the project as a run */
+  if (session && service && typeof service.get === 'function') {
+    try {
+      const directory = service.get(session);
+      if (typeof directory === 'string' && directory.trim() !== '') return directory;
+    } catch {
+      // Fall through to the header; a broken optional service must not break a turn.
+    }
+  }
+  if (session) {
+    try {
+      const resolved = resolveRunForSession(session, { workingDirectory: service });
+      if (typeof resolved.run === 'string') return resolved.run;
+    } catch {
+      /* no run: the host consumer must not treat the project as a run */
+    }
   }
   return null;
 }
```

## 修复关联

- fix change: `openspec/changes/fix-host-session-directory-and-receipts/proposal.md`
- `packages/bizsim-pack/src/index.js`
- `tests/lib/host/host-directory.spec.mjs`
- 扫过同类位置：`packages/bizsim-pack/src/host/workspace.mjs` (`resolveRunForSession` 已正确校验 `isRunDir`)。

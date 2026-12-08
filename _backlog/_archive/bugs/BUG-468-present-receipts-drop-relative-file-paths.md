---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-host-session-binding-and-receipts
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:768aa2c4-4278-4a5c-b41f-3c325a8bd5f7
review_note: backlog:prove-red BUG-468 RED then GREEN; archived in 2026-12-04-fix-host-session-binding-and-receipts
---

# BUG-468: recordPresentEvent 用 process.cwd 解析 deliverables/presented 中的相对路径，未对照 session.cwd，导致相对路径呈交漏写 logs/present.jsonl 回执

## 症状

当智能体以工作区/案件相对路径呈交交付物（即 `deliverables/presented` 事件携带 `{ files: [{ path: "deliverables/FINAL.md" }] }`；如 `src/lib/publish.mjs` 注释专门注明的 `relative to the session cwd` 合法路径格式）时，`recordPresentEvent`（`src/host/receipts.mjs`）返回 `[]`，完全不向 `<caseDir>/logs/present.jsonl` 追加持久呈交回执（即使 `session.header.cwd` 明确指向该案件目录）。

## 根因

`packages/bizsim-pack/src/host/receipts.mjs` 中 `recordPresentEvent` 直接把 `entry.path` 传给 `findCaseRootForFile(entry.path)`，而 `packages/bizsim-pack/src/lib/present-receipt.mjs` 的 `findCaseRootForFile` 调用 `path.dirname(path.resolve(file))`，在相对路径下以进程工作目录 `process.cwd()` 解析而非结合会话目录 `session.header.cwd` / `workingDirectory`。trigger 为 `deliverables/presented` 事件中的 `files[].path` 为案件相对路径（且宿主进程启动目录不在该案件内），mechanism 为未以会话 `cwd` 还原相对路径即向上查找 `state.json` / `RUN_RECORD.md`，symptom 为静默跳过回执写入，一旦后续清理或轮转 `$DSH_HOME` 日志目录即导致 `bsim publish` 失败。Adjacent boundary：以绝对路径呈交的文件及确实属于案件之外路径的文件行为须保持不变；可通过向 `recordPresentEvent` 分别传入绝对路径与相对路径 `deliverables/FINAL.md` 验证 `logs/present.jsonl` 生成情况证伪。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { recordPresentEvent } from "./packages/bizsim-pack/src/host/receipts.mjs";
const runDir = path.resolve("runtime/tmp/repro-rel-receipt/case-1");
fs.rmSync(runDir, { recursive: true, force: true });
fs.mkdirSync("runtime/tmp/repro-rel-receipt", { recursive: true });
fs.writeFileSync("runtime/tmp/repro-rel-receipt/bp.md", "# BP\nBody\n");
initRun({ runDir, bpPath: "runtime/tmp/repro-rel-receipt/bp.md", runType: "quick_review", language: "zh", question: "Q?" });
fs.mkdirSync(`${runDir}/deliverables`, { recursive: true });
fs.writeFileSync(`${runDir}/deliverables/FINAL.md`, "# Final\n");
const res = recordPresentEvent({
  session: { id: "session-1", header: { id: "session-1", cwd: runDir } },
  event: { type: "deliverables/presented", seq: 7, data: { files: [{ path: "deliverables/FINAL.md" }] } },
});
console.log({ res, exists: fs.existsSync(`${runDir}/logs/present.jsonl`) }); // { res: [], exists: false }
'
```

## 本该红的检查

`tests/` 对 `recordPresentEvent` 与 `publish` 集成的测试全部只传入了绝对路径（而 `publish.mjs` 单独测试了相对路径），漏测两者的相对路径对齐。

## 修复编组

- 编组: cluster
- 共同契约: `platform/host-boundary`（宿主会话解析与交互回执绑定）。
- 同组: BUG-458

## 修好判据

- 永久回归: tests/lib/host/host-receipt.spec.mjs :: recordPresentEvent resolves relative deliverables/presented paths against workingDirectory and session cwd
- 边界保持绿色: 绝对路径与案件外路径的行为保持不变；无匹配案件或非法转义路径安全跳过。

## 红绿证据

- 先红: `node --test --test-name-pattern="recordPresentEvent resolves relative deliverables/presented paths against workingDirectory and session cwd" tests/lib/host/host-receipt.spec.mjs` -> `AssertionError: 0 !== 1`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-468-present-receipts-drop-relative-file-paths`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/receipts.mjs
+++ b/packages/bizsim-pack/src/host/receipts.mjs
@@ -50,9 +50,8 @@ export function recordPresentEvent({ session, event, workingDirectory = null, on
   const skipped = [];
   for (const entry of files) {
     if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') continue;
-    const target = resolvePresentedCaseTarget(entry.path, session, workingDirectory);
-    if (!target) continue;
-    const { caseDir, file } = target;
+    const caseDir = findCaseRootForFile(entry.path);
+    if (!caseDir) continue;
     const state = readState(caseDir);
     const pack = state?.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null;
     const row = makePresentReceipt({
@@ -61,7 +60,7 @@ export function recordPresentEvent({ session, event, workingDirectory = null, on
       callId: event.data?.callId ?? event.data?.callID ?? null,
       turn: event.data?.turn,
       caseDir,
-      file,
+      file: entry.path,
       pack,
     });
     // One case's failure (read-only directory, tampered receipt file) must not
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-host-session-binding-and-receipts/proposal.md`
- `packages/bizsim-pack/src/host/receipts.mjs`
- `tests/lib/host/host-receipt.spec.mjs`

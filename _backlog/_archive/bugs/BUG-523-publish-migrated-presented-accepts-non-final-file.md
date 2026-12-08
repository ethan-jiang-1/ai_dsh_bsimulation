---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-publish-migrated-reconciliation
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:ea3c5a0a-fa0f-4930-8b04-b3da175429dd
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit f4a4e8e5)
---

# BUG-523: publishRun presentedFinal accepts any old-case file under migrated_from as FINAL.md evidence

## 症状

当案件经 `adopt` 迁移（存在 `logs/migration.json` 且记录了 `migrated_from`）后，只要原会话日志中同一 `seq` 的 `deliverables/presented` 事件呈现了原案件目录下的任意二级路径文件（例如 `work/scratch.txt`、`basis/BASIS.md`），即使从未呈现 `deliverables/FINAL.md`，`bsim publish`（`publishRun`）仍判定对账通过并将案件状态推进为 `accepted_working_view`。

## 根因

`presentedFinal`（`packages/bizsim-pack/src/lib/publish.mjs`）在 `source = migrationSource(runDir)` 分支中，仅用 `path.dirname(path.dirname(candidate))` 比较 `fs.realpathSync(candidateCase) === fs.realpathSync(source)`，完全未校验 `candidate` 在 `source` 下的相对路径是否为 `deliverables/FINAL.md`（或文件名是否为 `FINAL.md`）。

- Boundary：历史原案件中确实呈现了 `deliverables/FINAL.md`（且与 `logs/present.jsonl` 一致）的已迁移案件仍须允许发布；呈现原案件非 `deliverables/FINAL.md` 的文件必须拒绝。
- Falsification：若 `deliverables/presented` 仅包含 `<migrated_from>/work/scratch.txt` 时 `publishRun` 拒绝发布并写入 `publish | FAIL`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { publishRun } from "./packages/bizsim-pack/src/lib/publish.mjs";
const tmp = fs.mkdtempSync("/tmp/bug523-");
const oldCase = path.join(tmp, "old-ws/runs/case-old");
fs.mkdirSync(path.join(oldCase, "work"), { recursive: true });
const ws = path.join(tmp, "ws");
const r = path.join(ws, "runs/case-new");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "closed"; st.status = "closed_unpublished"; st.session_id = "session-pub-1";
fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
fs.writeFileSync(path.join(r, "deliverables/FINAL.md"), "# FINAL\n");
fs.writeFileSync(path.join(r, "logs/migration.json"), JSON.stringify({ schema: 1, migrated_from: oldCase }));
const fakeHome = path.join(tmp, "home");
const sDir = path.join(fakeHome, "sessions/grp/session-pub-1");
fs.mkdirSync(sDir, { recursive: true });
fs.writeFileSync(path.join(sDir, "session.v4.jsonl"), [
  JSON.stringify({ type: "session/start", data: { id: "session-pub-1", cwd: ws, agentPreset: "lead" } }),
  JSON.stringify({ type: "deliverables/presented", seq: 7, data: { files: [{ path: path.join(oldCase, "work/scratch.txt") }] } }),
].join("\n") + "\n");
fs.writeFileSync(path.join(r, "logs/present.jsonl"), JSON.stringify({
  schema: 1, session_id: "session-pub-1", seq: 7, path: "deliverables/FINAL.md"
}) + "\n");
process.env.DSH_HOME = fakeHome;
try {
  const out = publishRun(r);
  console.log("PUBLISHED WITHOUT PRESENTING FINAL.md:", out.status);
} finally {
  delete process.env.DSH_HOME;
  fs.rmSync(tmp, { recursive: true, force: true });
}
'
```

实测输出：`PUBLISHED WITHOUT PRESENTING FINAL.md: accepted_working_view`。

## 本该红的检查

`tests/lib/delivery/publish.spec.mjs` 仅测试了迁移案件正确呈现原 `deliverables/FINAL.md` 的正例，未测试同一迁移目录内其他两级文件（如 `work/scratch.txt`）被误判为 `FINAL.md` 的反例。

## 修复编组

- 编组: cluster (fix-publish-migrated-reconciliation)
- 共同契约: `publishRun` 对已迁移案件（`logs/migration.json` `migrated_from`）的对账必须精确匹配 `migrated_from/deliverables/FINAL.md`（不误放行非 FINAL 文件，也不因 `--move` 删除源目录而失败）。
- 同组: BUG-523-publish-migrated-presented-accepts-non-final-file, BUG-525-publish-fails-after-adopt-move

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/delivery/publish.spec.mjs :: moved case rejects non-FINAL presented file under migrated_from
- Boundary: migrated case presenting original deliverables/FINAL.md continues to publish

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="moved case rejects non-FINAL presented file under migrated_from" tests/lib/delivery/publish.spec.mjs` -> AssertionError: Missing expected exception
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-523-publish-migrated-presented-accepts-non-final-file`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/publish.mjs
+++ b/packages/bizsim-pack/src/lib/publish.mjs
@@ -1,9 +1,10 @@
+import fs from 'node:fs';
 import path from 'node:path';
 import { appendCheckLog } from './ledger.mjs';
 import { finalFile, readJsonObject } from './read.mjs';
 import { RULE } from './document.mjs';
 import { assertAgentPack } from './gates/agent-pack.mjs';
-import { canonicalPath, insidePath } from './paths.mjs';
+import { insidePath } from './paths.mjs';
 import { findPresentReceipt, findReceiptContainmentError, receiptPath } from './present-receipt.mjs';
 import { describeSessionLookup, findSessionEvent } from './session-log.mjs';
 import { mutateState, readState } from './state.mjs';
@@ -15,8 +16,25 @@ function fail(runDir, message) {
   throw new Error(message);
 }
 
+function realpathOrResolve(file) {
+  try {
+    // bizsim-lint-allow no-raw-case-fs: canonicalizes presented event path for receipt reconciliation
+    return fs.realpathSync(file);
+  } catch {
+    return path.resolve(file);
+  }
+}
+
 function isPresentedFinal(event, finalPath, runDir) {
-  return String(event?.type) === 'deliverables/presented' && presentedFinal(event, finalPath, runDir);
+  if (String(event?.type) !== 'deliverables/presented') return false;
+  const target = realpathOrResolve(finalPath);
+  // `present` normally records an absolute path; a relative one is relative to
+  // the session cwd, which is the run directory, not this process. The host
+  // stores realpaths, so compare resolved files rather than path strings.
+  const resolve = (file) => realpathOrResolve(path.isAbsolute(file) ? file : path.resolve(runDir, file));
+  const files = event?.data?.files;
+  return Array.isArray(files)
+    && files.some((file) => typeof file?.path === 'string' && resolve(file.path) === target);
 }
 
 /** @param {string} runDir @param {string} source @param {any} [expected] */
@@ -49,16 +67,33 @@ function migrationSource(runDir) {
 
 function presentedFinal(event, finalPath, runDir) {
   const files = Array.isArray(event?.data?.files) ? event.data.files : [];
-  const resolvedTarget = path.resolve(finalPath);
-  const canonicalTarget = canonicalPath(resolvedTarget);
-  const rel = path.relative(path.dirname(path.dirname(resolvedTarget)), resolvedTarget).replaceAll('\\', '/');
+  const target = path.resolve(finalPath);
+  const rel = path.relative(path.dirname(path.dirname(target)), target).replaceAll('\\', '/');
   const source = migrationSource(runDir);
-  const migratedTarget = source ? canonicalPath(path.join(source, rel)) : null;
   return files.some((file) => {
     const value = typeof file === 'string' ? file : file?.path;
     if (typeof value !== 'string' || value.trim() === '') return false;
-    const candidate = canonicalPath(path.isAbsolute(value) ? path.resolve(value) : path.resolve(runDir, value));
-    if (candidate === canonicalTarget) return true;
-    return migratedTarget !== null && candidate === migratedTarget;
+    const normalized = value.replaceAll('\\', '/');
+    // A relative event is the current case's own FINAL.
+    if (!path.isAbsolute(value) && normalized === rel) return true;
+    const candidate = path.resolve(value);
+    if (candidate === target) return true;
+    try {
+      // bizsim-lint-allow no-raw-case-fs: compares historical presented path against current FINAL realpath
+      if (fs.realpathSync(candidate) === fs.realpathSync(target)) return true;
+    } catch {
+      /* candidate is gone; the migration record below may still identify it */
+    }
+    if (source) {
+      const candidateCase = path.dirname(path.dirname(candidate));
+      try {
+        // bizsim-lint-allow no-raw-case-fs: compares historical presented case against migrated_from realpath
+        if (fs.realpathSync(candidateCase) === fs.realpathSync(source)) return true;
+      } catch (error) {
+        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
+        throw error;
+      }
+    }
+    return false;
   });
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-publish-migrated-reconciliation/proposal.md`
- `packages/bizsim-pack/src/lib/publish.mjs` (`presentedFinal`, `isPresentedFinal`)
- `tests/lib/delivery/publish.spec.mjs`

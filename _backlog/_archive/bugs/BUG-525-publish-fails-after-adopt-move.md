---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-publish-migrated-reconciliation
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:ea3c5a0a-fa0f-4930-8b04-b3da175429dd
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit f4a4e8e5)
---

# BUG-525: bsim publish fails after bsim adopt --move when old migrated_from path no longer exists

## 症状

当已结束未发布（`closed_unpublished`）且已呈现 `deliverables/FINAL.md` 的案件经 `bsim adopt --move` 迁移到新工作区后（原目录已删除），在同一台机器（`$DSH_HOME` 仍存在原会话日志）执行 `bsim publish` 失败（退出码 `2`），报错 `receipt at .../logs/present.jsonl does not reconcile with the session log`。

## 根因

`presentedFinal`（`packages/bizsim-pack/src/lib/publish.mjs`）在 `source = migrationSource(runDir)` 分支中调用 `fs.realpathSync(source)` 与 `fs.realpathSync(candidateCase)` 比对目录。在 `--move`（或旧工作区已被清理）场景下，`migrated_from` 目录已从磁盘消失，`fs.realpathSync(source)` 抛出 `ENOENT` 被 catch 返回 `false`，导致合法迁移案件在会话日志存在时反而无法发布。

- Boundary：仅当 `candidate` 规范路径确实指向 `migrated_from/deliverables/FINAL.md` 时才判定为迁移案件的 `FINAL` 呈现（避免 BUG-523 的非 FINAL 误放行），即使 `migrated_from` 已被 `--move` 删除也应按归一化路径比对成功。
- Falsification：若 `bsim adopt --move` 迁移已呈现 `FINAL.md` 的案件后 `bsim publish` 退出 `0` 并置 `accepted_working_view`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { makePresentReceipt, appendPresentReceipt } from "./packages/bizsim-pack/src/lib/present-receipt.mjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug525-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const env = { ...process.env, DSH_HOME: "", BSIM_HOME: "", BSIM_WORKSPACE: "" };
const bp = path.join(root, "plan.md"); fs.writeFileSync(bp, "# Plan\nRev $10M.\n");
const home = path.join(root, "home"); const wsA = path.join(root, "wsA"); const wsB = path.join(root, "wsB");
fs.mkdirSync(wsA); fs.mkdirSync(wsB);
const cA = path.join(wsA, "runs", "case-pub"); fs.mkdirSync(path.dirname(cA), { recursive: true });
initRun({ runDir: cA, bpPath: bp, runType: "quick_review", question: "q" });
const st = JSON.parse(fs.readFileSync(path.join(cA, "state.json"), "utf8"));
st.phase = "closed"; st.status = "closed_unpublished"; st.session_id = "session-pub-move";
fs.writeFileSync(path.join(cA, "state.json"), JSON.stringify(st, null, 2));
const fA = path.join(cA, "deliverables", "FINAL.md"); fs.writeFileSync(fA, "# FINAL\n\n- outcome_kind: adopted\n");
appendPresentReceipt(cA, makePresentReceipt({ sessionId: "session-pub-move", seq: 5, callId: "c5", caseDir: cA, file: fA }));
const sdir = path.join(home, "sessions", "g", "session-pub-move"); fs.mkdirSync(sdir, { recursive: true });
fs.writeFileSync(path.join(sdir, "session.v4.jsonl"), JSON.stringify({ type: "deliverables/presented", seq: 5, data: { callId: "c5", files: [{ path: fA }] } }) + "\n");
spawnSync(process.execPath, [cli, "adopt", cA, "--workspace", wsB, "--move"], { encoding: "utf8", env: { ...env, DSH_HOME: home } });
const cB = path.join(wsB, "runs", "case-pub");
const rPub = spawnSync(process.execPath, [cli, "publish", cB], { encoding: "utf8", env: { ...env, DSH_HOME: home } });
console.log(JSON.stringify({ publishExit: rPub.status, stderr: rPub.stderr.trim() }));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`publishExit: 2`，报错 `bsim: cannot publish: receipt at .../wsB/runs/case-pub/logs/present.jsonl does not reconcile with the session log ...`。

## 本该红的检查

`tests/lib/delivery/publish.spec.mjs` 仅测试了不带 `--move`（原目录仍存在）或无 `DSH_HOME` 会话日志时的 `publish`，未测试 `--move` 后源目录消失且本机存在会话日志的场景。

## 修复编组

- 编组: cluster (fix-publish-migrated-reconciliation)
- 共同契约: `publishRun` 对已迁移案件（`logs/migration.json` `migrated_from`）的对账必须精确匹配 `migrated_from/deliverables/FINAL.md`（不误放行非 FINAL 文件，也不因 `--move` 删除源目录而失败）。
- 同组: BUG-523-publish-migrated-presented-accepts-non-final-file, BUG-525-publish-fails-after-adopt-move

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/delivery/publish.spec.mjs :: moved case reconciles deliverables FINAL after adopt move removes migrated_from
- Boundary: unmoved and migrated non-FINAL paths continue to follow exact reconciliation rules

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="moved case reconciles deliverables FINAL after adopt move removes migrated_from" tests/lib/delivery/publish.spec.mjs` -> Error: cannot publish: receipt ... does not reconcile
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-525-publish-fails-after-adopt-move`（反向补丁见下）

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

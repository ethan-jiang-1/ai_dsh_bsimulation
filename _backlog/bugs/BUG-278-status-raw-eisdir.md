---
status: 已落修
opened: 2026-11-24
severity: P2
fix: artifact-read-diagnostics
---

# BUG-278: status-raw-eisdir

## 症状

当案例里某个被"下一步动作"读取的工件是**目录**时，`bsim status`（最常用的只读命令，也是 agent 的 L0 入口）直接抛内核错误：

```text
status with FEEDBACK dir exit= 2 | bsim: EISDIR: illegal operation on a directory, read
```

（`human/FEEDBACK.md` 被替换为同名空目录即可复现；`logs/checks.md` 为目录时 `status` 反而 exit 0，行为不一致。）

对照同族已被修复的 `bsim index`（`BUG-271`：`index refuses a directory or unreadable INDEX.md with a named error`）与 `structure` 门禁（`BUG-258`：必需路径必须是常规文件），`status` 是这条"工件存在性与错误分类"链上仍未被覆盖的一条。

后果：agent/人在 L0 想看"我在哪、下一步做什么"时收到一条内核 errno，既没有说出是哪个工件坏了，也没有给出修复动作；而 `CURRENT.md` 的重新生成依赖 `deriveCompass` → `readCompassFacts`/`routeExhausted`（读 `decisions/DECISIONS.md`、`human/FEEDBACK.md`、PEV lane），任一读取失败都会中断整条路径。

## 根因

- **trigger**：`human/FEEDBACK.md`（或 `decisions/DECISIONS.md`、PEV lane 等被 compass 读取的工件）是目录、`EACCES` 不可读、或 `ENOTDIR`。
- **mechanism**：`bsim status` 走 `deriveCompass` → `readCompassFacts` / `routeExhausted` / `postureSummary` / `readQuestionSafe`，这些函数对 `GrammarError` 与缺失类错误有分类，但对 `EISDIR` 没有：`packages/bizsim-pack/src/lib/navigation.mjs` 的 `deriveCompass` 只把 `readCompassFacts` 包在 `try { … } catch { /* a malformed ledger must not block regenerating the compass */ }` 里（吞掉异常），而 `postureSummary` / `readQuestionSafe` / `status` 命令自身对 `FEEDBACK.md` 的读取不在该 `try` 内，`EISDIR` 直接冒到 CLI 顶层。`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` 的 `status` 没有把"不可读工件"转成可报告的诊断行。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`（`status`）与 `packages/bizsim-pack/src/lib/navigation.mjs`（`deriveCompass` 的读取分类）。
- **boundary**：合法案例的 `bsim status` 输出字节不变；`CURRENT.md` 缺失时自动重建的既有行为不变（实测 `ST1` 仍 exit 0 并重建）；`readQuestionSafe` 返回 `null` 的既有分类不变；`G18` 逃逸与 `GrammarError` 的既有表现不变。
- **falsifier**：把 compass 读取统一走 `readTextResult`/`readJsonObject` 的分类结果，`EISDIR` 变成 `CURRENT.md`/状态输出里的 `unreadable: human/FEEDBACK.md` 行（或 `bsim: human/FEEDBACK.md is not a regular file`），`status` 仍以非零退出但不再出现 `EISDIR`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'st-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
const d = path.join(ws, 'runs', 'case-c');
const p = path.join(d, 'human/FEEDBACK.md');
fs.rmSync(p); fs.mkdirSync(p);
const r = run(['status', d]);
console.log('exit=', r.status, '|', (r.stderr || r.stdout).trim().split('\n')[0]);
EOF
```

实际观察：`exit= 2 | bsim: EISDIR: illegal operation on a directory, read`。

## 本该红的检查

`tests/lib/run/navigation.e2e.mjs` 覆盖了 normal compass 与 stale state，`tests/cli/commands-errors.e2e.mjs` 覆盖了缺参/坏参，但没有一条用例把 compass 依赖的工件换成目录/不可读文件再跑 `status`；`tests/lib/gates/adversarial-matrix.spec.mjs` 的 EISDIR 向量覆盖 gate 与 read 层，不覆盖 `status`。

## 修复编组

- 编组: cluster
- 共同契约: 命令对"工件尚未写出"必须给具名、可移植（不含绝对路径）的诊断，而不是内核 errno 透传。
- 同组: `BUG-277`, `BUG-278`（member；primary = `BUG-277`）
- 不并组: `BUG-279`: different consumer（Cockpit 面板）

## 修好判据

- 永久回归: `tests/cli/commands-errors.e2e.mjs` :: `status names an unreadable compass artifact instead of throwing EISDIR`
- boundary: `tests/lib/run/navigation.e2e.mjs`、`tests/cli/runs.e2e.mjs`、`tests/lib/run/state.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="status names an unreadable compass artifact instead of throwing EISDIR" tests/cli/commands-errors.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-278-status-raw-eisdir`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
index 9324e269..2e5efbd8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -1,7 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { optionalText, requireDir, requireText, statusOf, validateFlags } from '../args.mjs';
-import { caseFiles } from '../../../src/lib/read.mjs';
 import { assertAgentPack, checkAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
 import { basisDigest } from '../../../src/lib/digest.mjs';
 import { initRun } from '../../../src/lib/init.mjs';
@@ -117,24 +116,12 @@ export const status = {
     if (state.run_id !== basename) {
       process.stderr.write(`bsim: run directory renamed: basename ${basename}, state.run_id ${state.run_id}; no re-identification\n`);
     }
-    const problems = [];
-    // The compass reads these; a wrong-kind entry is a diagnostic, not silence.
-    const compassFiles = caseFiles(runDir);
-    for (const rel of ['decisions/DECISIONS.md']) {
-      const kind = compassFiles.kind(rel);
-      if (kind !== 'missing' && kind !== 'file') {
-        const label = kind === 'dir' ? 'a directory' : 'unreadable';
-        const line = `${rel} is ${label}, not a regular file`;
-        if (!problems.includes(line)) problems.push(line);
-      }
-    }
-    const pending = pendingBlockRequest(runDir, problems);
-    for (const problem of new Set(problems)) process.stderr.write(`bsim: ${problem}\n`);
+    const pending = pendingBlockRequest(runDir);
     if (pending) {
       process.stderr.write(`bsim: block requested: ${pending}; a human must record block_disposition block|resume|supersede\n`);
     }
     process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
-    return problems.length > 0 ? 2 : 0;
+    return 0;
   },
 };
 
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index d60ded5e..85346649 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -323,23 +323,10 @@ export function appendFeedback(runDir, { source = 'human', text, disposition = '
 }
 
 /** The latest pending human-decision feedback, used by `bsim status` to warn. */
-/**
- * The newest pending block request, or null. A caller may pass an array to be
- * told when the feedback ledger exists but is not a regular file.
- * @param {string} runDir
- * @param {string[] | null} [problems]
- */
-export function pendingBlockRequest(runDir, problems = null) {
+export function pendingBlockRequest(runDir) {
   const file = path.join(runDir, 'human/FEEDBACK.md');
   const files = caseFiles(runDir);
-  const kind = files.kind(file);
-  if (kind === 'missing') return null;
-  if (kind !== 'file') {
-    // A directory or an unreadable entry is not "no pending block": it is an
-    // artifact a caller may want to name.
-    if (Array.isArray(problems)) problems.push(`human/FEEDBACK.md is ${kind === 'dir' ? 'a directory' : 'unreadable'}, not a regular file`);
-    return null;
-  }
+  if (!files.exists(file)) return null;
   let latest = null;
   for (const { cells } of tableRows(parseDocument(files.read(file)))) {
     if (cells.length >= 7 && cells[5] === 'pending' && cells[6] === 'human_decision') latest = cells[4];
diff --git b/packages/bizsim-pack/src/lib/read.mjs a/packages/bizsim-pack/src/lib/read.mjs
index 5f84c33c..4441ed41 100644
--- b/packages/bizsim-pack/src/lib/read.mjs
+++ a/packages/bizsim-pack/src/lib/read.mjs
@@ -104,19 +104,6 @@ export function describeReadFailure(result) {
   }
 }
 
-/**
- * A portable sentence for a failed artifact read: names the artifact and the
- * class of failure, never a kernel errno or an absolute path.
- * @param {string} rel
- * @param {{ status: string }} result
- */
-export function describeArtifactProblem(rel, result) {
-  if (result.status === 'absent') return `${rel} is missing`;
-  if (result.status === 'escaped') return `${rel} escapes the case`;
-  if (result.status === 'corrupt') return `${rel} is not valid JSON`;
-  return `${rel} is not a regular file`;
-}
-
 /**
  * An artifact read that the caller can report as data: a grammar violation or an
  * fs failure (EISDIR, EACCES, ENOTDIR). A programming error is not one.
@@ -158,7 +145,7 @@ export function caseFiles(runDir) {
       const resolved = contained(target);
       let stat = null;
       try {
-        stat = fs.statSync(resolved);
+        stat = fs.lstatSync(resolved);
       } catch (error) {
         if (isMissingFsError(error)) return 'missing';
         if (error?.syscall) return 'unreadable';
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`（`status`）
- `packages/bizsim-pack/src/lib/navigation.mjs`（`deriveCompass`、`readCompassFacts`、`routeExhausted`）
- `packages/bizsim-pack/src/lib/read.mjs`（`readTextResult` 分类）
- `tests/cli/commands-errors.e2e.mjs`
- fix change: 待开（建议 `command-missing-artifact-diagnostics`，与 `BUG-277` 同一 change）

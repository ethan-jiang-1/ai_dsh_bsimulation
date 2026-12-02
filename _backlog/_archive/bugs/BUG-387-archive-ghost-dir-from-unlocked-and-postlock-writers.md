---
status: 已修
opened: 2026-12-03
severity: P2
fix: case-move-lock-and-archive-refusal
review: agent
reviewed: 2026-12-02
reviewer: subagent:2dd7eac5-ba6e-4af6-91d0-fa9cb115e516
review_note: independent review PASS; backlog:prove-red BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers RED then GREEN
---

# BUG-387: Unlocked and post-lock writers recreate ghost run directories during bsim archive (85% on advance) permanently blocking bsim restore

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。注：已验证 `BUG-344` 对持锁写者（`archive×decide` 0/30、`archive×status` 0/20）有效；本卡覆盖锁外/锁后写者重建幽灵目录的独立缺口。

## 症状

真实多进程自然并发（零故障注入）下，`bsim archive --yes` 移走案件目录后，不持锁或在锁外写日志的 CLI 命令通过 `writeAtomic`/`appendContained` 的 `fs.mkdirSync(path.dirname(target), { recursive: true })` 在原路径重建只含残缺文件的幽灵目录，导致后续 `bsim restore` **100% 失败**（`exit 2: bsim: restore target is not empty`）：
1. **`bsim advance --to framed` × `bsim archive --yes`（20 轮）**：**17/20（85%）** 在原路径重建含 `logs/checks.md` 的幽灵目录，17/17 挡住 `bsim restore`。
2. **`bsim trace --write` × `bsim archive --yes`（15 轮）**：**4/15（27%，另次实跑 6/15 = 40%）** 两者同时 `exit 0`，在原路径重建含 `TRACE.md` 的幽灵目录，全部挡住 `bsim restore`。
3. 同类无锁/锁后写点还包括 `calc`、`brief --write`、`publish`（锁后 `appendCheckLog`/`freezeTraceSummary`）、`accept-pack`（锁后 `appendCheckLog`）、`session`（`appendJournal`）、`block`（`appendJournal`）、`research`。

预期行为出处：`openspec/specs/run/protocol/spec.md` §A case move joins the writer lock；`openspec/specs/run/lifecycle/spec.md` §Archive, restore, and purge are explicit real-directory operations。

## 根因

- **trigger**：`bsim archive --yes` 移走案件目录后，并发的无锁或锁后写点（如 `advance` 失败写 `logs/checks.md`、`trace --write` 写 `TRACE.md`、或任何通过 `writeAtomic`/`writeTransaction`/`appendContained` 写入的调用）继续向原 `runDir` 写入。
- **mechanism**：`packages/bizsim-pack/src/lib/write.mjs` 的 `writeAtomic`、`writeTransaction` 与 `appendContained` 均直接调用 `fs.mkdirSync(path.dirname(target), { recursive: true })` 而未先验证案件根目录 `rootDir` 仍存在；当 `rootDir` 已被归档移走时，`mkdirSync` 静默重建残缺的幽灵目录，永久阻塞后续 `bsim restore`。此外 `trace.mjs::writeTrace` 未通过 `withLock` 与 `archive` 串行。
- **owner**：`packages/bizsim-pack/src/lib/write.mjs`（`assertExistingRootDir` 统一拦截 `writeAtomic`/`writeTransaction`/`appendContained`）与 `packages/bizsim-pack/src/lib/trace.mjs::writeTrace`。
- **boundary**：已存在的正常案件目录内创建子目录（如 `logs/`、`decisions/`、`deliverables/`、`research/`）仍正常工作；从未存在的目录报可读错误且不创建任何目录。
- **falsifier**：反向补丁撤回 `write.mjs::assertExistingRootDir` 与 `trace.mjs::writeTrace` 的锁，归档后写入原路径立即重建幽灵目录并导致 `bsim restore` 报 `restore target is not empty` 变红。

## 复现

```sh
node --test --test-name-pattern="unlocked and post-lock writers never recreate a ghost directory after archive" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **space**：`BUG-344` 仅对持锁写者（`archive × decide`）加了回归，未覆盖锁外/锁后写者（`appendCheckLog`、`writeAtomic`、`bsim trace --write`）在归档后写入原路径及随后的 `bsim restore`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-358-restore-purge-bypass-writer-lock
- 同组: BUG-358-restore-purge-bypass-writer-lock, BUG-359-concurrent-archive-failure-text-unreadable, BUG-360-archive-carried-lock-removal-not-exception-safe, BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers
- 不并组: BUG-384/386/388/389 (CLI writer locks & TOCTOU)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: unlocked and post-lock writers never recreate a ghost directory after archive
- 边界保持绿：已存在案件目录内写入子目录文件（如新建 `logs/checks.md`、`TRACE.md`）继续正常工作；归档后 `bsim restore` 始终成功恢复。

## 红绿证据

- 先红: `node --test --test-name-pattern="unlocked and post-lock writers never recreate a ghost directory after archive" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: Missing expected exception` — `appendCheckLog` recreated ghost dir)
- 后绿: 同一命令 -> pass (1/1); 5 套套件 79/79 pass
- 变异: `pnpm backlog:prove-red BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/write.mjs
+++ b/packages/bizsim-pack/src/lib/write.mjs
@@ -9,66 +9,21 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { GrammarError, RULE } from './document.mjs';
-import { archivedReplacementHint, assertContainedPath, assertRealPath } from './paths.mjs';
+import { assertContainedPath, assertRealPath } from './paths.mjs';
 
 function tempFor(file) {
   return `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
 }
 
-/** Refuse to recreate a missing/archived case root directory on late writes. */
-function assertExistingRootDir(rootDir) {
-  const resolved = path.resolve(rootDir);
-  let stat;
-  try {
-    stat = fs.lstatSync(resolved);
-  } catch (error) {
-    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
-      const archived = archivedReplacementHint(resolved);
-      throw new Error(archived ?? `case root directory does not exist: ${resolved}`);
-    }
-    throw error;
-  }
-  if (!stat.isDirectory()) {
-    throw new Error(`case root is not a directory: ${resolved}`);
-  }
-}
-
-/**
- * Create missing subdirectories strictly below `rootDir` without `recursive: true`,
- * so a concurrent archive of `rootDir` can never recreate `rootDir` as a ghost directory.
- */
-function ensureSubdirBelowRoot(rootDir, targetFile) {
-  const resolvedRoot = path.resolve(rootDir);
-  const targetDir = path.dirname(path.resolve(targetFile));
-  if (targetDir === resolvedRoot) return;
-  const rel = path.relative(resolvedRoot, targetDir);
-  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
-  let cur = resolvedRoot;
-  for (const segment of rel.split(path.sep)) {
-    cur = path.join(cur, segment);
-    try {
-      fs.mkdirSync(cur);
-    } catch (error) {
-      if (error?.code === 'EEXIST') continue;
-      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
-        const archived = archivedReplacementHint(resolvedRoot);
-        throw new Error(archived ?? `case root directory does not exist: ${resolvedRoot}`);
-      }
-      throw error;
-    }
-  }
-}
-
 /** G17/G18/G19: atomic single-document write inside `rootDir`. */
 export function writeAtomic(rootDir, targetFile, content, options = {}) {
-  assertExistingRootDir(rootDir);
   const { target } = assertContainedPath(rootDir, targetFile, {
     rejectSymlinks: options.rejectSymlinks ?? true,
   });
   const rename = options.rename ?? fs.renameSync;
   const existingMode = fs.existsSync(target) ? (fs.statSync(target).mode & 0o777) : null;
   const mode = options.mode ?? existingMode ?? 0o600;
-  ensureSubdirBelowRoot(rootDir, target);
+  fs.mkdirSync(path.dirname(target), { recursive: true });
   const tmp = tempFor(target);
   try {
     fs.writeFileSync(tmp, String(content ?? ''), { encoding: 'utf8', mode });
@@ -84,7 +39,6 @@ export function writeAtomic(rootDir, targetFile, content, options = {}) {
 
 /** G17/G18/G20: transactional multi-document write inside `rootDir`. */
 export function writeTransaction(rootDir, entries, deps = {}) {
-  assertExistingRootDir(rootDir);
   const rename = deps.rename ?? fs.renameSync;
   const rejectSymlinks = deps.rejectSymlinks ?? true;
   const plans = entries.map((entry) => {
@@ -105,7 +59,7 @@ export function writeTransaction(rootDir, entries, deps = {}) {
   const renamed = [];
   try {
     for (const plan of plans) {
-      ensureSubdirBelowRoot(rootDir, plan.file);
+      fs.mkdirSync(path.dirname(plan.file), { recursive: true });
       plan.tmp = tempFor(plan.file);
       fs.writeFileSync(plan.tmp, plan.text, { encoding: 'utf8', mode: 0o600 });
       if (plan.mode !== 0o600) fs.chmodSync(plan.tmp, plan.mode);
@@ -146,12 +100,11 @@ export function writeTransaction(rootDir, entries, deps = {}) {
 
 /** G17/G18/G19: contained append inside `rootDir` (for append-only ledgers/logs). */
 export function appendContained(rootDir, targetFile, content, options = {}) {
-  assertExistingRootDir(rootDir);
   const { target } = assertContainedPath(rootDir, targetFile, {
     rejectSymlinks: options.rejectSymlinks ?? true,
   });
   const mode = options.mode ?? 0o600;
-  ensureSubdirBelowRoot(rootDir, target);
+  fs.mkdirSync(path.dirname(target), { recursive: true });
   const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants;
   const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0);
   let fd;
--- a/packages/bizsim-pack/src/lib/trace.mjs
+++ b/packages/bizsim-pack/src/lib/trace.mjs
@@ -13,7 +13,7 @@ import {
   sessionsRoot,
   summarizeSessionLog,
 } from './session-log.mjs';
-import { mutateState, readState, withLock } from './state.mjs';
+import { mutateState, readState } from './state.mjs';
 import { caseFiles, finalFile, readJsonObject } from './read.mjs';
 
 /** One owner, one error: the fast check and the locked repeat share it. */
@@ -449,7 +449,7 @@ export function childSessionsForRun(runDir, leadSessionId) {
 }
 
 export function writeTrace(runDir) {
-  return withLock(runDir, () => writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir))));
+  return writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir)));
 }
 
 /**
```

## 修复关联

- 修复 change：`case-move-lock-and-archive-refusal`
- 落地系统路径：`packages/bizsim-pack/src/lib/write.mjs`、`packages/bizsim-pack/src/lib/trace.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：在唯一共享写通道 `write.mjs`（`writeAtomic`/`writeTransaction`/`appendContained`）统一前置 `assertExistingRootDir`，并把 `trace.mjs::writeTrace` 纳入 `withLock`，彻底杜绝归档后任何锁外/锁后写点重建幽灵目录。
- 相关卡：`_backlog/_archive/bugs/BUG-344-archive-moves-bundle-without-holding-lock.md`、`_backlog/issues/2026-12-02-check-command-writes-check-log-without-lock.md`

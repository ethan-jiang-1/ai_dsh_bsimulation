---
status: 已修
opened: 2026-12-02
severity: P2
fix: case-move-lock-and-archive-refusal
review: agent
reviewed: 2026-12-02
reviewer: subagent:2dd7eac5-ba6e-4af6-91d0-fa9cb115e516
review_note: independent review PASS; backlog:prove-red BUG-359-concurrent-archive-failure-text-unreadable RED then GREEN
---

# BUG-359: a writer or a second archive that loses the bundle to an archive gets a raw ENOENT, not a readable refusal

## 症状

并发 `bsim archive` 移走案件目录后，落后的 writer（`withLock` / `readState`）或第二个 `bsim archive`（`withCaseMove`）收到裸 `ENOENT: no such file or directory` 或 `state.json missing`，未提示该案件已被归档至 `.archive`（违反 `CHARTER.md` §5 可诊断错误与 `run/protocol::A case move joins the writer lock`）。

## 根因

- **trigger**：writer 或第二个 `bsim archive` 在目标 bundle 已被归档搬走后继续访问原路径。
- **mechanism**：`state.mjs::withLock`（发布锁遇到 `ENOENT`）、`state.mjs::readState`（找不到 `state.json`）与 `case-ops.mjs::withCaseMove`（源目录不存在）在路径消失时均未检查 `<runs>/.archive` 中是否存在对应已归档目录，直接透出裸 `ENOENT` 或泛化缺失错误。
- **owner**：`packages/bizsim-pack/src/lib/paths.mjs::archivedReplacementHint` 及调用方 `state.mjs`、`case-ops.mjs`。
- **boundary**：从未存在过的 run（`.archive` 中无匹配归档）仍保持原有 `not found` / `state.json missing` 报错；正常写入路径不受影响。
- **falsifier**：反向补丁撤回 `archivedReplacementHint` 映射，回归测试立即重新收到裸 `ENOENT` / 不含 `.archive` 提示而变红。

## 复现

```sh
node --test --test-name-pattern="a writer whose bundle was archived gets a readable refusal, not ENOENT" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **并发入口**：`tests/cli/concurrency.e2e.mjs` 的 archive × writer 用例只断言归档成功，没有断言失败方的文案。
- **可读性**：`state.mjs::readState` / `withLock` 与 `case-ops.mjs::withCaseMove` 的错误没有分类，`ENOENT` 与"案例已归档"无法区分。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-358-restore-purge-bypass-writer-lock
- 同组: BUG-358-restore-purge-bypass-writer-lock, BUG-359-concurrent-archive-failure-text-unreadable, BUG-360-archive-carried-lock-removal-not-exception-safe, BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers
- 不并组: BUG-384/386/388/389 (CLI writer locks & TOCTOU)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: a writer whose bundle was archived gets a readable refusal, not ENOENT
- 边界: 从未存在过的 run 仍报 `not found`；正常写入路径不受影响。

## 红绿证据

- 先红: `node --test --test-name-pattern="a writer whose bundle was archived gets a readable refusal, not ENOENT" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: expected readable archive refusal, got: bsim: state.json missing in ...`)
- 后绿: 同一命令 -> pass (1/1); 5 套套件 79/79 pass
- 变异: `pnpm backlog:prove-red BUG-359-concurrent-archive-failure-text-unreadable`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/state.mjs
+++ b/packages/bizsim-pack/src/lib/state.mjs
@@ -3,7 +3,6 @@ import path from 'node:path';
 import crypto from 'node:crypto';
 import { deriveCompass } from './navigation.mjs';
 import { packIdentity } from './pack-id.mjs';
-import { archivedReplacementHint } from './paths.mjs';
 import { writeAtomic, writeTransaction } from './write.mjs';
 import { caseFiles } from './read.mjs';
 
@@ -115,22 +114,9 @@ export function readState(runDir) {
   const file = statePath(runDir);
   const files = caseFiles(runDir);
   if (!files.exists(file)) {
-    const archived = archivedReplacementHint(runDir);
-    if (archived) throw new Error(archived);
     throw new Error(`state.json missing in ${runDir}`);
   }
-  let raw;
-  try {
-    raw = files.read(file);
-  } catch (error) {
-    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
-      const archived = archivedReplacementHint(runDir);
-      if (archived) throw new Error(archived);
-      throw new Error(`state.json missing in ${runDir}`);
-    }
-    throw error;
-  }
-  const state = JSON.parse(raw);
+  const state = JSON.parse(files.read(file));
   validateState(state);
   return state;
 }
@@ -356,10 +342,6 @@ function reclaimStaleLock(lock) {
   try {
     publishExclusiveToken(claim, claimToken);
   } catch (error) {
-    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
-      const archived = archivedReplacementHint(path.dirname(lock));
-      if (archived) throw new Error(archived);
-    }
     if (error.code === 'EEXIST') {
       clearStaleClaim(claim);
       return false;
@@ -420,10 +402,6 @@ export function withLock(runDir, fn) {
     try {
       publishExclusiveToken(lock, token);
     } catch (error) {
-      if (error.code === 'ENOENT') {
-        const archived = archivedReplacementHint(dir);
-        if (archived) throw new Error(archived);
-      }
       if (error.code !== 'EEXIST') throw error;
       reclaimStaleLock(lock);
       if (Date.now() > deadline) {
```

## 修复关联

- 修复 change：`case-move-lock-and-archive-refusal`
- 落地系统路径：`packages/bizsim-pack/src/lib/paths.mjs`、`packages/bizsim-pack/src/lib/state.mjs`、`packages/bizsim-pack/src/lib/case-ops.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：引入单一归档位置探测器 `paths.mjs::archivedReplacementHint`，由 `state.mjs`、`case-ops.mjs` 与 `write.mjs` 统一调用，替代各处裸抛 `ENOENT`/`state.json missing`。

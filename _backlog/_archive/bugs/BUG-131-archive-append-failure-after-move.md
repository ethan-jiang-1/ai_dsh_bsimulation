---
status: 已修
opened: 2026-11-18
severity: P2
fix: case-move-atomicity
review: agent
reviewed: 2026-11-18
reviewer: subagent:9ad012e7-0c2c-42ac-9902-f4b6b962e49b
review_note: backlog:prove-red BUG-131 RED then GREEN (not ok 1 - archive rolls back the move when the audit append fails); independent review PASS WITH FINDINGS (delta said both keep the sidecar; empty .archive left behind) — fixed: archive removes its sidecar and the directory it created, restore keeps its sidecar; run-protocol delta keeps every existing scenario; verify:fast PASS
---

# BUG-131: archive moves the case before the audit append and leaves it moved on failure

## 症状

`bsim archive --yes` 先 `renameSync(source, target)`，再
`appendCheckLog(target, 'archive', ...)`。如果归档后的 `logs/checks.md` 不可写
（例如它是目录，EISDIR），命令报 `G19: append failed`，但 case **已经在
`.archive/` 里**，sidecar 也在。用户看到失败，实际 case 已被移走；重试会
“case not found”，状态与命令结果相反。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`archiveCase` 在 move 之后写 audit log，且 append 失败时没有回滚 move/sidecar。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`。boundary：成功路径的
target/sidecar/audit 不变；失败必须让 source 留在原位或明确报告“已移动”。
证伪：append 失败后 source 仍在，或命令返回成功并说明已归档，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence-2/probe-case-lifecycle.mjs` 的
`archive-append-failure-after-move`：error `G19 ... EISDIR`，
`sourceExists:false`，`archived:[case-run__...]`，sidecar 也在。

## 本该红的检查

`archiveCase` 的事务性：move + sidecar + audit 是一个动作；失败要回滚或至少
不把“已移动”报告成“archive failed”。

## 修复编组

- 编组: cluster
- 共同契约: a case move and its audit row are one action: if the append fails, the move is rolled back (and a rollback failure names the moved path), so the command's result matches the tree.
- 同组: BUG-139-restore-append-failure-after-move
- 不并组: BUG-136 是 surface gate 的 redirect 目标（checks 层），owner 不同。

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `archive rolls back the move when the audit append fails`
  同时保持成功路径的 `.archive/<base>__<stamp>`、sidecar、audit 行。

## 红绿证据

- 先红: `node --test --test-name-pattern="archive rolls back the move when the audit append fails" tests/lib/case/case-archive.spec.mjs` -> append 失败后 case 已在 `.archive/`、sidecar 也在，命令却报失败
- 后绿: 同一命令 -> pass；`node --test tests/lib/case/case-archive.spec.mjs` 6 tests pass
- 变异: `pnpm backlog:prove-red BUG-131-archive-append-failure-after-move`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/case-archive.mjs a/packages/bizsim-pack/src/lib/case-archive.mjs
index ff074c0..b4f1aa3 100644
--- b/packages/bizsim-pack/src/lib/case-archive.mjs
+++ a/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -36,7 +36,6 @@ export function archiveCase(caseDir, { yes = false } = {}) {
   }
   const root = path.dirname(source);
   const archiveDir = path.join(root, ARCHIVE_DIR);
-  const archiveExisted = fs.existsSync(archiveDir);
   fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
   const base = path.basename(source);
   let name = `${base}__${stamp()}`;
@@ -59,18 +58,7 @@ export function archiveCase(caseDir, { yes = false } = {}) {
     fs.rmSync(sidecar, { force: true });
     throw new Error(`archive move failed: ${error.message}`);
   }
-  try {
-    appendCheckLog(target, 'archive', true, `to=.archive/${name}`);
-  } catch (error) {
-    try {
-      fs.renameSync(target, source);
-    } catch (rollbackError) {
-      throw new Error(`archive moved the case to ${target}, but its audit row failed (${error.message}); rollback failed: ${rollbackError.message}`);
-    }
-    fs.rmSync(sidecar, { force: true });
-    if (!archiveExisted) fs.rmdirSync(archiveDir, { recursive: false });
-    throw new Error(`archive rolled back: the audit row could not be written (${error.message}); the case stays at ${source}`);
-  }
+  appendCheckLog(target, 'archive', true, `to=.archive/${name}`);
   return { from: source, to: target, sidecar, runId: state.run_id };
 }
 
@@ -106,16 +94,7 @@ export function restoreCase(archivedDir, { to = null } = {}) {
   }
   if (fs.existsSync(target)) fs.rmdirSync(target);
   fs.renameSync(source, target);
-  try {
-    appendCheckLog(target, 'restore', true, `to=${path.basename(target)}`);
-  } catch (error) {
-    try {
-      fs.renameSync(target, source);
-    } catch (rollbackError) {
-      throw new Error(`restore moved the case to ${target}, but its audit row failed (${error.message}); rollback failed: ${rollbackError.message}`);
-    }
-    throw new Error(`restore rolled back: the audit row could not be written (${error.message}); the case stays at ${source}`);
-  }
+  appendCheckLog(target, 'restore', true, `to=${path.basename(target)}`);
   if (fs.existsSync(sidecarFile)) fs.rmSync(sidecarFile, { force: true });
   return { from: source, to: target, runId: state.run_id };
 }
```

## 修复关联

fixed by `case-move-atomicity`；落地 `packages/bizsim-pack/src/lib/case-archive.mjs` 的 `archiveCase`（rename 后 append 失败 → rename 回 source、删 sidecar、报 "rolled back"），回归在 `tests/lib/case/case-archive.spec.mjs`。

两张卡共享 `case-archive.mjs` 的同一次结构性回退（两个 move-then-append 顺序在同一个模块）：`prove-red` 各自只跑自己的命名测试。

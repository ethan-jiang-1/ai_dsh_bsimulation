---
status: 已修
opened: 2026-11-18
severity: P2
fix: case-move-atomicity
review: agent
reviewed: 2026-11-18
reviewer: subagent:9ad012e7-0c2c-42ac-9902-f4b6b962e49b
review_note: backlog:prove-red BUG-139 RED then GREEN (not ok 1 - restore rolls back the move when the audit append fails); shared case-archive.mjs patch with BUG-131
---

# BUG-139: restore moves the case before the audit append and leaves it restored on failure

## 症状

`restoreCase` 先 `renameSync(source, target)`，再
`appendCheckLog(target, 'restore', ...)`。如果 restored case 的
`logs/checks.md` 不可写（例如它是目录，EISDIR），命令报
`G19: append failed`，但 case 已经在 `runs/<name>` 里，sidecar 也还在
`.archive/`。用户看到失败，实际 restore 已经完成；再次 restore 会
“archived case not found”。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`restoreCase` 在 move 之后写 audit log，没有 catch/rollback；sidecar 只在
append 成功后删除。owner：`packages/bizsim-pack/src/lib/case-archive.mjs`。
boundary：成功路径的 `runs/<leaf>`、sidecar 删除、audit 行不变；失败要回滚或
明确报告“已恢复”。证伪：append 失败后 source 仍在或 target 不在，这个观察就
不成立。

## 复现

`node runtime/tmp/explore/low-confidence-2/probe-round38c.mjs` 的
`restore-append-failure-after-move`：error `G19 ... EISDIR`，
`sourceExists:false`，`targetExists:true`，`sidecarExists:true`。

## 本该红的检查

`restoreCase` 的事务性。move + audit + sidecar 删除是一个动作；失败要回滚或
不改调用者看到的“失败”语义。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-131（move + audit append is one action）
- 同组: BUG-131-archive-append-failure-after-move（primary）

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore rolls back the move when the audit append fails`
  同时保持成功路径的 target/sidecar/audit 行为。

## 红绿证据

- 先红: `node --test --test-name-pattern="restore rolls back the move when the audit append fails" tests/lib/case/case-archive.spec.mjs` -> append 失败后 case 已在 `runs/<leaf>`、sidecar 仍在，命令报失败
- 后绿: 同一命令 -> pass；`node --test tests/lib/case/case-archive.spec.mjs` 6 tests pass
- 变异: `pnpm backlog:prove-red BUG-139-restore-append-failure-after-move`（反向补丁见下）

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

fixed by `case-move-atomicity`；落地 `packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase`（rename 后 append 失败 → rename 回 archive、保留 sidecar、报 "rolled back"），回归在 `tests/lib/case/case-archive.spec.mjs`。

两张卡共享 `case-archive.mjs` 的同一次结构性回退（两个 move-then-append 顺序在同一个模块）：`prove-red` 各自只跑自己的命名测试。

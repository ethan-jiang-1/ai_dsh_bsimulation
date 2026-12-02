---
status: 已修
opened: 2026-12-02
severity: P2
fix: case-move-lock-and-archive-refusal
review: agent
reviewed: 2026-12-02
reviewer: subagent:2dd7eac5-ba6e-4af6-91d0-fa9cb115e516
review_note: independent review PASS; backlog:prove-red BUG-360-archive-carried-lock-removal-not-exception-safe RED then GREEN
---

# BUG-360: a throw between the archive rename and the carried-lock removal leaves a locked archive

## 症状

`openspec/specs/run/protocol/spec.md` §A case move joins the writer lock 要求归档后的 bundle 永不残留 `.bsim.lock`。当 `archiveCase` 在 `renameDirWithRollback` 移走目录后、删锁前抛错（如 rollback 失败重抛或后续清理异常），`target/.bsim.lock` 留在归档目录中。

## 根因

- **trigger**：`archiveCase`（或 `restoreCase`）在目录 rename 之后、删除随包搬走的 `.bsim.lock` 之前抛出异常。
- **mechanism**：`packages/bizsim-pack/src/lib/case-archive.mjs::archiveCase` 在 `renameDirWithRollback` 之后顺序执行 `removePathForce(carried)`，未放进 `finally` 块；异常退出路径直接跳过清理，导致归档副本永久带锁。
- **owner**：`packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase`、`restoreCase`、`removeCarriedLock`）。
- **boundary**：正常归档路径、`--to`、符号链接源拒绝不受影响；若 `renameDirWithRollback` 已回滚，目标目录不存在，不误删源目录的锁。
- **falsifier**：反向补丁把 `removeCarriedLock` 移出 `finally`，故障注入回归测试在 `rename` 后抛错时立即留下 `target/.bsim.lock` 变红。

## 复现

```sh
node --test --test-name-pattern="a throwing carried-lock removal still leaves no lock in the archive" tests/lib/case/case-archive.spec.mjs
```

## 本该红的检查

- **故障注入**：`archiveCase` 没有可注入的 `deps` seam，测试无法确定性在 rename 后注入抛错；清理逻辑不在 `finally` 中。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-358-restore-purge-bypass-writer-lock
- 同组: BUG-358-restore-purge-bypass-writer-lock, BUG-359-concurrent-archive-failure-text-unreadable, BUG-360-archive-carried-lock-removal-not-exception-safe, BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers
- 不并组: BUG-384/386/388/389 (CLI writer locks & TOCTOU)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/case/case-archive.spec.mjs :: a throwing carried-lock removal still leaves no lock in the archive
- 边界: 正常归档路径单测必须保持绿；`--to` 与符号链接源不受影响。

## 红绿证据

- 先红: `node --test --test-name-pattern="a throwing carried-lock removal still leaves no lock in the archive" tests/lib/case/case-archive.spec.mjs` -> FAIL（未修复代码不支持 `deps` 注入且在 rollback-failed 抛错分支跳过删除 `target/.bsim.lock`）
- 后绿: 同一命令 -> pass (1/1); 5 套套件 79/79 pass
- 变异: `pnpm backlog:prove-red BUG-360-archive-carried-lock-removal-not-exception-safe`（反向补丁见下：保留 `deps` 仅把 `removeCarriedLock(target)` 移出 `finally`，使测试在 `target/.bsim.lock` 残留断言上直接变红）

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -88,13 +88,8 @@ export function archiveCase(caseDir, { yes = false, deps = /** @type {{ renameDi
         if (!archiveExisted) removeDirIfEmpty(archiveDir);
         if (error.message.includes('rollback failed')) throw error;
         throw new Error(`archive rolled back (${error.message}); the case stays at ${source}`);
-      } finally {
-        // The lock file moved with the bundle. Removing it in finally guarantees
-        // even a rollback-failed throw never leaves a locked archive behind,
-        // while guarding on `!pathExists(source)` avoids touching a foreign target
-        // if the rename itself failed before moving.
-        if (!pathExists(source)) removeCarriedLock(target);
       }
+      removeCarriedLock(target);
       return { from: source, to: target, sidecar, runId: state.run_id };
     },
   );
```

## 修复关联

- 修复 change：`case-move-lock-and-archive-refusal`
- 落地系统路径：`packages/bizsim-pack/src/lib/case-archive.mjs`
- 回归测试：`tests/lib/case/case-archive.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`archiveCase` 与 `restoreCase` 共用 `removeCarriedLock(target)` 且放进 `finally`，确保所有异常退出路径都不留下带锁的移动副本。

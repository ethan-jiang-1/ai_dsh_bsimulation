---
status: 已修
opened: 2026-11-24
severity: P1
fix: rerun-transaction-unroll
review: agent
reviewed: 2026-11-24
reviewer: subagent:7da3b93a-4bd4-4fc5-b0d7-f12e33960716
review_note: backlog:prove-red BUG-249 RED then GREEN; reviewer 7da3b93a APPROVE; M23 mutant from-string unchanged so it still bites
---

# BUG-249: rerun-unrolled-rotation-on-mutate-failure

## 症状

执行 `bsim rerun <runDir> --reason <text>` 时，若目录轮转（`rotateRunIterationDirs`）已经把 8 个活动目录移入 `history/iter-<old>/` 并复制了新模板，但紧接着的 `mutateState(...)` 失败（例如 `frame/GOAL.md` 为 `G18` 越界软链导致 `deriveCompass` 抛 `GrammarError`）：
1. **活动目录已被掏空而状态未推进**：`state.json` 仍停在 `iteration: 0, phase: 'simulated'`，`logs/checks.md` 没有审计行，而原本的 `assessment/`、`scenarios/`、`panel/`、`pev/`、`deliverables/`、`decisions/`、`candidates/`、`work/` 已被搬进 `history/iter-0/`；
2. **修复触发因素后重试 `bsim rerun` 依然永久失败**：即便修复了 `frame/GOAL.md` 再运行 `bsim rerun`，也会因为 `history/iter-0/` 已存在刚才搬过去的目录而抛出 `G20: rerun history collision: history/iter-0/candidates already exists`，将 case 永久卡死。这违反 `openspec/specs/run-gates/spec.md#L550` 与 `openspec/specs/run-protocol/spec.md#L612` 的失败回滚/原子转换契约。

实测输出：
- `frame/GOAL.md` 为越界 symlink 时执行 `bsim rerun` -> exit `2`（`G18`）；
- 此时 `state.json` 仍为 `iteration: 0, phase: 'simulated'`，而 `assessment/CUSTOM.md` 已不在工作目录、已进入 `history/iter-0/assessment/CUSTOM.md`；
- 将 `frame/GOAL.md` 恢复为普通文件后再次执行 `bsim rerun` -> exit `2`: `bsim: G20: rerun history collision: history/iter-0/candidates already exists`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: case 在 `simulated|reviewed|validated` 满足 `rerun` 条件，但 `mutateState`（`validateState`、`deriveCompass`、`writeTransaction`）在 `rotateRunIterationDirs` 之后抛出异常。
- **mechanism**: `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs` 第 33-34 行先调用 `rotateRunIterationDirs(...)` 修改文件系统，再调用 `mutateState(...)` 更新 `state.json` 与 `CURRENT.md`。`BUG-235` 只在 `rotateRunIterationDirs` 内部捕获了自身 `renameSync`/`cpSync` 失败的回滚，而 `rerun.mjs` 对后续 `mutateState` 抛出异常未做任何预检或回滚（既没有在轮转前先验证/计算 `next` 与 `compass`，也没有在 `mutateState` 失败时把 `history/iter-<old>/` 中的目录还原并删除新建模板），造成半成品与不可重试的 `history/iter-<old>` 碰撞锁死。
- **owner**: `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`（`rerun`）与 `packages/bizsim-pack/src/lib/write.mjs`（`rotateRunIterationDirs`）。
- **boundary**: 正常的 `bsim rerun`（以及 `BUG-235` 覆盖的 `history/iter-<old>/<dir>` 预冲突）行为必须保持不变；`mutateState` 失败时不得修改工作目录、不得留下 `history/iter-<old>`、也不得推进 `iteration` / `revision`。
- **falsifier**: 在 `withLock` 内先构造 `next` 并用 `validateState(next)` + `deriveCompass(runDir, next)`（或用可回滚事务包装 `rotateRunIterationDirs` + 写盘），确保先校验/能完整提交；重跑同一复现时，首次失败后 `assessment/CUSTOM.md` 仍在原位、`history/iter-0` 不存在，修复 `GOAL.md` 后重试 `bsim rerun` 成功退出 `0`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug249-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const stFile = path.join(runDir, 'state.json');
  const st = JSON.parse(fs.readFileSync(stFile, 'utf8'));
  st.phase = 'simulated';
  fs.writeFileSync(stFile, JSON.stringify(st, null, 2));
  execFileSync(process.execPath, ['packages/bizsim-pack/scripts/bsim/cli.mjs', 'status', runDir]);
  const outside = path.join(tmp, 'out-goal.md');
  fs.writeFileSync(outside, '# GOAL\n');
  fs.rmSync(path.join(runDir, 'frame/GOAL.md'));
  fs.symlinkSync(outside, path.join(runDir, 'frame/GOAL.md'));
  fs.writeFileSync(path.join(runDir, 'assessment/CUSTOM.md'), 'KEEP_ME\n');
  try { execFileSync(process.execPath, ['packages/bizsim-pack/scripts/bsim/cli.mjs', 'rerun', runDir, '--reason', 'test']); } catch {}
  console.log({
    iterAfterFail: JSON.parse(fs.readFileSync(stFile, 'utf8')).iteration,
    inHistory: fs.existsSync(path.join(runDir, 'history/iter-0/assessment/CUSTOM.md')),
    inActive: fs.existsSync(path.join(runDir, 'assessment/CUSTOM.md')),
  });
  fs.rmSync(path.join(runDir, 'frame/GOAL.md'));
  fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), '# GOAL\n');
  execFileSync(process.execPath, ['packages/bizsim-pack/scripts/bsim/cli.mjs', 'rerun', runDir, '--reason', 'retry']);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`iterAfterFail: 0, inHistory: true, inActive: false`，随后重试退出 `2`（`rerun history collision: history/iter-0/candidates already exists`）。

## 本该红的检查

- **断言 / 混沌矩阵面**：`BUG-235` 只向 `rotateRunIterationDirs` 内部步骤注入了碰撞，没有把 `rerun` 的后半步 `mutateState` 失败（如 `deriveCompass` 遇 `frame/GOAL.md` `G18`）作为整体命令事务测试。

## 修复编组

- 编组: solo
- 不并组: BUG-235: already archived (`rotateRunIterationDirs` internal collision); BUG-239: already archived (`mutateState` compass order)

## 修好判据

- 永久回归: `tests/lib/run/failure-rerun.e2e.mjs` :: `rerun leaves iteration directories untouched and retryable when state/compass commit fails`
- boundary: `tests/lib/run/failure-rerun.e2e.mjs` 原有轮转与冲突回滚测试全部保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="rerun leaves iteration directories untouched and retryable when state/compass commit fails" tests/lib/run/failure-rerun.e2e.mjs` -> fail（`history/iter-0` 残留）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-249-rerun-unrolled-rotation-on-mutate-failure`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs a/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
index 06abea45..783682f4 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
@@ -30,25 +30,17 @@ export const rerun = {
         throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`);
       }
       const old = state.iteration;
-      const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir());
-      let next;
-      try {
-        next = mutateState(runDir, (draft) => {
-          draft.iteration = old + 1;
-          draft.phase = 'basis';
-          draft.status = 'draft_by_agent';
-          draft.basis_digest = null;
-          draft.active_candidate = null;
-          draft.active_decision = null;
-          // A new iteration starts a new comparison; the old round never carries over.
-          draft.comparison_round = 0;
-        });
-      } catch (error) {
-        // state.json (and the compass derived from it) never committed: put the
-        // iteration directories back so the case is retryable, not locked out.
-        rotation.undo();
-        throw error;
-      }
+      rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir());
+      const next = mutateState(runDir, (draft) => {
+        draft.iteration = old + 1;
+        draft.phase = 'basis';
+        draft.status = 'draft_by_agent';
+        draft.basis_digest = null;
+        draft.active_candidate = null;
+        draft.active_decision = null;
+        // A new iteration starts a new comparison; the old round never carries over.
+        draft.comparison_round = 0;
+      });
       appendJournal(runDir, 'lead', `Rerun from iteration ${old}: ${reason}`);
       appendCheckLog(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`);
       process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
diff --git b/packages/bizsim-pack/src/lib/write.mjs a/packages/bizsim-pack/src/lib/write.mjs
index a7c9f660..d2ec6375 100644
--- b/packages/bizsim-pack/src/lib/write.mjs
+++ a/packages/bizsim-pack/src/lib/write.mjs
@@ -174,24 +174,6 @@ export function rotateRunIterationDirs(runDir, oldIteration, dirs, templateRoot)
   fs.mkdirSync(history, { recursive: true });
   const moved = [];
   const copied = [];
-  // The rotation is only half of a rerun; the caller commits the state and the
-  // compass after it. `undo` is the same rollback for its own failure and for
-  // the caller's, so a failed rerun is a no-op, not a half-rotated case.
-  const undo = () => {
-    for (const name of [...copied].reverse()) {
-      fs.rmSync(path.join(runDir, name), { recursive: true, force: true });
-    }
-    for (const name of [...moved].reverse()) {
-      fs.renameSync(path.join(history, name), path.join(runDir, name));
-    }
-    if (createdHistory) {
-      try {
-        fs.rmdirSync(history);
-      } catch {
-        /* leave pre-existing or non-empty dir undisturbed */
-      }
-    }
-  };
   try {
     for (const name of present) {
       fs.renameSync(path.join(runDir, name), path.join(history, name));
@@ -204,9 +186,21 @@ export function rotateRunIterationDirs(runDir, oldIteration, dirs, templateRoot)
       copied.push(name);
     }
   } catch (error) {
-    undo();
+    for (const name of copied) {
+      fs.rmSync(path.join(runDir, name), { recursive: true, force: true });
+    }
+    for (const name of moved.reverse()) {
+      fs.renameSync(path.join(history, name), path.join(runDir, name));
+    }
+    if (createdHistory) {
+      try {
+        fs.rmdirSync(history);
+      } catch {
+        /* leave pre-existing or non-empty dir undisturbed */
+      }
+    }
     if (error instanceof GrammarError) throw error;
     throw new GrammarError(RULE.TRANSACTION, `rerun rotation failed: ${error.message}`);
   }
-  return { history, undo };
+  return history;
 }
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs` (`rerun`)
- `packages/bizsim-pack/src/lib/write.mjs` (`rotateRunIterationDirs`)
- `packages/bizsim-pack/src/lib/state.mjs` (`mutateState`)
- `tests/lib/run/failure-rerun.e2e.mjs`

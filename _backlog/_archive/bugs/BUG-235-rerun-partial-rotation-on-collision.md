---
status: 已修
opened: 2026-11-23
severity: P1
fix: rerun-rotation-rollback
review: agent
reviewed: 2026-11-23
reviewer: subagent:c4df3a1e-395f-42d8-865c-0fbcd52aa9a7
review_note: backlog:prove-red BUG-235 RED then GREEN; subagent review PASS
---

# BUG-235: bsim rerun 在 history/iter 目录碰撞时半途崩溃导致案例目录撕裂

## 症状

当 `history/iter-<old>` 中已存在某个子目录（例如中断残留或手动创建的 `history/iter-0/panel`）时，执行 `bsim rerun <runDir> --reason "..."` 会先将 `assessment/`、`candidates/`、`pev/` 移入 `history/iter-0/`，随后在搬运 `panel/` 时抛 `ENOTEMPTY` 崩溃；结果 `assessment/`、`candidates/`、`pev/` 从案例根目录消失，`panel/` 之后目录留在根目录，而 `state.json` 的 `iteration` 仍为 `0`。

违反契约（`openspec/specs/run-protocol/spec.md` & `docs/design/85-artifact-grammar.md` G20）：
- `rerun` 的多目录轮转与模板重置必须全成或全退，失败时原案例必须保持完整可用、不得留下半截移动的撕裂目录。

## 根因

- **trigger**：`history/iter-<old>` 已存在（非空或与待归档子目录同名碰撞），或旋转循环中途出现 rename 失败。
- **mechanism**：`packages/bizsim-pack/src/lib/write.mjs` 的 `rotateRunIterationDirs` 仅检查了 `history/iter-<old>` 无 symlink，未预检 `history/iter-<old>` 是否已存在目标碰撞，也未对已 `renameSync` 的子目录维护回滚列表；一旦循环第 K 个目录 `renameSync` 失败，前 K-1 个目录已留在 `history/iter-<old>` 中且无回滚逻辑。
- **owner**：`packages/bizsim-pack/src/lib/write.mjs`（`rotateRunIterationDirs`）。
- **boundary**：正常无碰撞的 `bsim rerun`（包括缺少部分可选子目录的合法案例）必须保持原有 `history/iter-<old>` 归档与模板重置结果不变。
- **falsifier**：在 `rotateRunIterationDirs` 中先预检 `history/iter-<old>`（禁止覆盖/碰撞已有归档目录）并为已重命名目录加上逆向回滚，碰撞时直接失败且 `assessment/`、`candidates/` 等全部留在原地。

## 复现

```sh
# 在 phase=simulated 的案例下预先创建 history/iter-0/panel/keep.txt
bsim rerun <runDir> --reason "partial rotation"
# 观察输出: exit 2 (ENOTEMPTY on panel); assessment/ 与 candidates/ 已从 <runDir> 消失，panel/ 留原地，state.iteration 仍为 0
# 期望输出: 拒绝或回滚，所有目录仍在 <runDir> 原位且 state.json 不变
```

## 本该红的检查

1. **故障注入面（`tests/lib/run/failure-rerun.e2e.mjs`）**：现有测试覆盖了 `history` symlink 拒绝，但未测试“预存 `history/iter-<old>` 碰撞或循环中途 `rename` 失败时的原子回滚”，也无对应 mutant。

## 修复编组

- 编组: solo
- 不并组: `rotateRunIterationDirs` 是唯一迭代目录轮转实现（`case-ops.mjs` 的 `renameDirWithRollback` 已负责单目录回滚）。

## 修好判据

- 永久回归: `tests/lib/run/failure-rerun.e2e.mjs` :: `rerun leaves all iteration directories intact when history target already collides`
- boundary: `tests/lib/run/failure-rerun.e2e.mjs` 与 `M23` mutant 全绿，正常 `rerun` 行为不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="rerun leaves all iteration directories intact when history target already collides" tests/lib/run/failure-rerun.e2e.mjs` -> fail (`ENOENT ... assessment`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-235-rerun-partial-rotation-on-collision`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/write.mjs a/packages/bizsim-pack/src/lib/write.mjs
index d2ec6375..d15383ea 100644
--- b/packages/bizsim-pack/src/lib/write.mjs
+++ a/packages/bizsim-pack/src/lib/write.mjs
@@ -150,57 +150,14 @@ export function rotateRunIterationDirs(runDir, oldIteration, dirs, templateRoot)
     if (stat) assertRealPath(runDir, name, { label: `rerun ${name}` });
     present.push(name);
   }
-  let historyStat = null;
-  try {
-    historyStat = fs.lstatSync(history);
-  } catch (error) {
-    if (error.code !== 'ENOENT') throw error;
-  }
-  if (historyStat) {
-    if (!historyStat.isDirectory()) {
-      throw new GrammarError(RULE.TRANSACTION, `rerun history target history/iter-${oldIteration} is not a directory`);
-    }
-    for (const name of present) {
-      try {
-        fs.lstatSync(path.join(history, name));
-        throw new GrammarError(RULE.TRANSACTION, `rerun history collision: history/iter-${oldIteration}/${name} already exists`);
-      } catch (error) {
-        if (error instanceof GrammarError) throw error;
-        if (error.code !== 'ENOENT') throw error;
-      }
-    }
-  }
-  const createdHistory = !historyStat;
   fs.mkdirSync(history, { recursive: true });
-  const moved = [];
-  const copied = [];
-  try {
-    for (const name of present) {
-      fs.renameSync(path.join(runDir, name), path.join(history, name));
-      moved.push(name);
-    }
-    for (const name of dirs) {
-      const source = path.join(templateRoot, name);
-      if (!fs.existsSync(source)) continue;
-      fs.cpSync(source, path.join(runDir, name), { recursive: true, force: true });
-      copied.push(name);
-    }
-  } catch (error) {
-    for (const name of copied) {
-      fs.rmSync(path.join(runDir, name), { recursive: true, force: true });
-    }
-    for (const name of moved.reverse()) {
-      fs.renameSync(path.join(history, name), path.join(runDir, name));
-    }
-    if (createdHistory) {
-      try {
-        fs.rmdirSync(history);
-      } catch {
-        /* leave pre-existing or non-empty dir undisturbed */
-      }
-    }
-    if (error instanceof GrammarError) throw error;
-    throw new GrammarError(RULE.TRANSACTION, `rerun rotation failed: ${error.message}`);
+  for (const name of present) {
+    fs.renameSync(path.join(runDir, name), path.join(history, name));
+  }
+  for (const name of dirs) {
+    const source = path.join(templateRoot, name);
+    if (!fs.existsSync(source)) continue;
+    fs.cpSync(source, path.join(runDir, name), { recursive: true, force: true });
   }
   return history;
 }
```

## 修复关联

- 修复变更：`rerun-rotation-rollback`
- 涉及路径：`packages/bizsim-pack/src/lib/write.mjs`、`tests/lib/run/failure-rerun.e2e.mjs`

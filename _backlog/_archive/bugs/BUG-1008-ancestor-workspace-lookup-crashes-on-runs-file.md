---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1008-ancestor-workspace-lookup-crashes-on-runs-file: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1008: resolveTarget and resolveWorkspace throw on unrelated ancestor carrying a file or symlink named runs

## 症状

从某个深层目录向上寻找最近的 workspace 时，即使更上层存在合法的 workspace（`<outer>/runs/.bizsim.json`），只要中间任意一个无关祖先目录碰巧存在名为 `runs` 的普通文件或 symlink，`resolveTarget`（`packages/bizsim-pack/src/lib/workspace.ts`）和 `resolveWorkspace`（`packages/bizsim-pack/scripts/bsim/commands/runs.ts`）就会立即抛出 `runs is a file, not a run set directory`（或 `symlink-runs`），中止向上查找。

## 根因

Trigger → mechanism → symptom：
- `resolveTarget`（`packages/bizsim-pack/src/lib/workspace.ts`）与 `resolveWorkspace`（`packages/bizsim-pack/scripts/bsim/commands/runs.ts`）在向上遍历祖先目录的 `for (;;)` 循环中，先无条件调用 `runSetDir(dir)`，再调用 `qualifiesAsWorkspace(dir)`。
- `runSetDir(dir)` 会对任何非目录或 symlink 的 `<dir>/runs` 直接抛错，导致与 BizSim 完全无关的祖先目录阻止正常向上解析。

Owner：`packages/bizsim-pack/src/lib/workspace.ts`（`resolveTarget`）与 `packages/bizsim-pack/scripts/bsim/commands/runs.ts`（`resolveWorkspace`）。

Boundary：
- 显式 `--workspace`、`BSIM_WORKSPACE` 或 setup record 指定的目标若自身拥有 symlink/file `runs`，仍必须继续以 `symlink-runs` / `runs-not-directory` 明确拒绝。

## 复现

在隔离临时目录创建（`laneC-repro.ts` C-12）：
- `<outer>/runs/.bizsim.json`（合法 workspace）
- `<outer>/bad-ancestor/runs`（普通文件，内容 `'not a dir'`）
- `<outer>/bad-ancestor/sub/deep`（作为 `cwd`）

调用 `resolveTarget({ cwd: nested, env: null, record: null, explicit: null })`。

观察输出：

```text
C-12 OBSERVED: {
  errMsg: 'workspace .../outer-c12/bad-ancestor: .../outer-c12/bad-ancestor/runs is a file, not a run set directory; move it or choose another workspace'
}
```

预期输出：跳过非 workspace 的祖先 `<outer>/bad-ancestor`，继续向上命中合法 workspace `<outer>`。

## 本该红的检查

**缺失检查面：空间/边界输入**。现有 `symlink-runs` / `runs-not-directory` 测试直接将该目录作为显式 `--workspace` 传入，未测试祖先自动发现路径上遇到无关 `runs` 文件/symlink 的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: `ancestor workspace lookup skips unrelated ancestors with a non-directory or symlink runs`
- boundary：显式传入带 symlink 或普通文件 `runs` 的 workspace 仍明确报错拒绝。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/host/host-workspace.spec.ts -t "ancestor workspace lookup skips unrelated ancestors with a non-directory or symlink runs"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/host/host-workspace.spec.ts -t "ancestor workspace lookup skips unrelated ancestors with a non-directory or symlink runs"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1008-ancestor-workspace-lookup-crashes-on-runs-file` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/runs.ts a/packages/bizsim-pack/scripts/bsim/commands/runs.ts
index 031e90da..5e22a645 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/runs.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/runs.ts
@@ -94,8 +94,9 @@ export function resolveWorkspace({ explicit = null }: ResolveWorkspaceOptions =
   }
   let dir = path.resolve(process.cwd())
   for (;;) {
+    const runSet = runSetDir(dir)
     if (qualifiesAsWorkspace(dir)) {
-      return { workspace: dir, root: runSetDir(dir), source: 'ancestor' }
+      return { workspace: dir, root: runSet, source: 'ancestor' }
     }
     const parent = path.dirname(dir)
     if (parent === dir) break
diff --git b/packages/bizsim-pack/src/lib/workspace.ts a/packages/bizsim-pack/src/lib/workspace.ts
index e78265e2..b7dfc442 100644
--- b/packages/bizsim-pack/src/lib/workspace.ts
+++ a/packages/bizsim-pack/src/lib/workspace.ts
@@ -47,17 +47,9 @@ export function qualifiesAsRunSet(dir: string): boolean {
   }
 }
 
-/** A workspace is a directory whose `runs/` is a real qualifying directory. */
+/** A workspace is a directory whose `runs/` qualifies. */
 export function qualifiesAsWorkspace(dir: string): boolean {
-  const runs = path.join(dir, 'runs')
-  try {
-    if (fs.lstatSync(runs).isSymbolicLink()) return false
-  } catch (error) {
-    const code = errorCodeOf(error)
-    if (code === 'ENOENT' || code === 'ENOTDIR') return false
-    throw error
-  }
-  return qualifiesAsRunSet(runs)
+  return qualifiesAsRunSet(path.join(dir, 'runs'))
 }
 
 /** A typed refusal: `code` is what the routes and doctor report. */
@@ -206,8 +198,9 @@ export function resolveTarget({
 
   let dir: string = canonicalPath(cwd)
   for (;;) {
+    const runSet = runSetDir(dir)
     if (qualifiesAsWorkspace(dir)) {
-      return { kind: 'workspace', workspace: dir, runSet: runSetDir(dir), source: 'ancestor' }
+      return { kind: 'workspace', workspace: dir, runSet, source: 'ancestor' }
     }
     const parent = path.dirname(dir)
     if (parent === dir) break
```

## 修复关联

- `packages/bizsim-pack/src/lib/workspace.ts`（`resolveTarget`、`runSetDir`）
- `packages/bizsim-pack/scripts/bsim/commands/runs.ts`（`resolveWorkspace`）

---
status: 已修
opened: 2026-11-19
severity: P2
fix: cli-route-boundaries
review: agent
reviewed: 2026-11-19
reviewer: subagent:8808f4fa-e251-40b6-a3ed-f4a846229ea4
review_note: backlog:prove-red BUG-171-index-workspace-run-dir RED then GREEN (its own named regression, one-file reverse patch)
---

# BUG-171: list/index accept a run dir as workspace and write runs/INDEX.md inside the run

## 症状

`bsim index --workspace <runDir>` exit 0，创建 `<run>/runs/` 并写
`<run>/runs/INDEX.md (0 case(s))`；`bsim list --workspace <runDir>` 随后 exit 0
`(no runs)`。run bundle 被当成 project workspace，产品在一个 run 里写了
`runs/` 目录。`assertWorkspace` 对同一输入会拒绝并提示 project 目录，但
list/index 没有走它。

## 根因

[runs.mjs](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs) 的
list/index 用 `workspaceOfInput`；[workspace.mjs](../../packages/bizsim-pack/src/lib/workspace.mjs)
的 `workspaceOfInput` 只拒绝 run set，不拒绝 run bundle（`assertWorkspace`
在 166-172 行有 run bundle 检查）。owner：
`packages/bizsim-pack/scripts/bsim/commands/runs.mjs` +
`src/lib/workspace.mjs`。boundary：真正 project workspace 的 list/index 不变；
run set 仍拒绝；run bundle 应拒绝且不写。证伪：runDir 被拒绝，这个观察就不
成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §4：
`bsim index --workspace $RUN; bsim list --workspace $RUN` → index 写
`$RUN/runs/INDEX.md`，list `(no runs)`。

## 本该红的检查

deployment/run-protocol 的 run-set/workspace 分离与 run bundle 不是 workspace。
现有 [workspace-resolve.spec.mjs](../../tests/cli/workspace-resolve.spec.mjs)
只通过 `assertWorkspace` 测 run-bundle 拒绝；[runs.e2e.mjs](../../tests/cli/runs.e2e.mjs)
没有 list/index 传 run dir。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/runs.e2e.mjs` :: `list and index refuse a run bundle as workspace`
  同时保持 project workspace、run set、缺 workspace。

## 红绿证据

- 先红: `node --test --test-name-pattern="list and index refuse a run bundle as workspace" tests/cli/runs.e2e.mjs` -> 见卡内先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-171-index-workspace-run-dir`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/workspace.mjs a/packages/bizsim-pack/src/lib/workspace.mjs
index 8f4a589..e4c18a2 100644
--- b/packages/bizsim-pack/src/lib/workspace.mjs
+++ a/packages/bizsim-pack/src/lib/workspace.mjs
@@ -35,9 +35,4 @@ export function qualifiesAsWorkspace(dir) {
 function refuseRunSet(resolved, shown = resolved) {
   const canonical = canonicalPath(resolved);
-  if (fs.existsSync(path.join(canonical, 'state.json')) && fs.existsSync(path.join(canonical, 'RUN_RECORD.md'))) {
-    const parent = path.dirname(canonical);
-    const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
-    throw new Error(`workspace ${shown} is a run bundle, not a project directory; pass ${project} as the workspace`);
-  }
   if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
     throw new Error(
```

## 修复关联

fixed by `cli-route-boundaries`；owner `packages/bizsim-pack/src/lib/workspace.mjs`，回归在 `tests/cli/runs.e2e.mjs`。本卡补丁只回退该文件的边界检查。

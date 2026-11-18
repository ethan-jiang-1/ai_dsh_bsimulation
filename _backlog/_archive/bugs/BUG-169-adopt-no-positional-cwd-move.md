---
status: 已修
opened: 2026-11-19
severity: P1
fix: cli-route-boundaries
review: agent
reviewed: 2026-11-19
reviewer: subagent:8808f4fa-e251-40b6-a3ed-f4a846229ea4
review_note: backlog:prove-red BUG-169-adopt-no-positional-cwd-move RED then GREEN (its own named regression, one-file reverse patch)
---

# BUG-169: adopt with no caseDir resolves cwd, and --move deletes that run

## 症状

`cd` 进一个已初始化的 run，运行
`bsim adopt --workspace <W> --move`（没有 `<caseDir>`）。exit 0，JSON
`{source:"<RUN>", target:"<W>/runs/<base>", moved:true}`；源 run 被删除，目标
是它的 copy。一个漏掉位置的命令把当前 run 移走/删了。

## 根因

[adopt.mjs](../../packages/bizsim-pack/scripts/bsim/commands/adopt.mjs) 的
`path.resolve(positional[1] ?? '')`：缺 positional 变成 cwd；`flags.move ===
true` 时删除源。owner：
`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`。boundary：有
`<caseDir>` 的 adopt/move 不变；cwd 不是 run 时现有“not a run bundle”不变；
缺 positional 应 usage error（exit 2），源不动。证伪：缺 positional 退出 2 且
源在，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §2：
`cd $RUN; bsim adopt --workspace $W --move` → exit 0，`moved:true`，源删除。

## 本该红的检查

adopt usage `<caseDir> ... [--move]` 与 “source only with explicit --move”。
现有 [adopt.e2e.mjs](../../tests/cli/adopt.e2e.mjs) 的
“adopt with no positional resolves the current directory and refuses it” 只从
repo cwd 跑（不是 run），没有 cwd-is-run + `--move`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` :: `a missing caseDir is a usage error even inside a run`
  同时保持显式 caseDir、cwd 非 run、`--move` 的成功路径。

## 红绿证据

- 先红: `node --test --test-name-pattern="a missing caseDir is a usage error even inside a run" tests/cli/adopt.e2e.mjs` -> 见卡内先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-169-adopt-no-positional-cwd-move`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
index d21dddf..ce21673 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
@@ -15,6 +15,5 @@ export const adopt = {
   run({ positional, flags }) {
     allowFlags(flags, ['workspace', 'move', 'slug']);
-    if (!positional[1]) throw new Error('missing <caseDir>');
-    const source = path.resolve(positional[1]);
+    const source = path.resolve(positional[1] ?? '');
     if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`case not found: ${source}`);
     if (!isRun(source)) throw new Error(`${source} is not a run bundle (no state.json)`);
```

## 修复关联

fixed by `cli-route-boundaries`；owner `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`，回归在 `tests/cli/adopt.e2e.mjs`。本卡补丁只回退该文件的边界检查。

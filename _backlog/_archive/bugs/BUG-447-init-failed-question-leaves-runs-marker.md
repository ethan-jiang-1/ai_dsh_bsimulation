---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-init-atomicity-before-runs-marker
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:27408832-0b0f-4bd4-a2fb-0f224ca40235
review_note: backlog:prove-red BUG-447-init-failed-question-leaves-runs-marker RED then GREEN; 34/34 init tests + verify:fast pass
---

# BUG-447: bsim init 创建 runs/.bizsim.json 先于 question 校验，失败后在干净工作区残留运行集目录

## 症状

在干净工作区上执行 `bsim init --bp <path> --type quick_review --question "## Not a valid question"` 时，CLI 按预期以退出码 2 报错退出（`bsim: question would be read as structure: "## Not a valid question"`），但失败后仍在目标工作区下残留已创建的 `runs/`、`runs/.bizsim.json` 和 `runs/.gitignore`，未保持失败不写入磁盘的原子性。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` 中 `init.run` 在创建运行集目录（`ensureRunsDir(workspace)` + `writeRunSetMarker(runs)`）之后才调用 `initRun(...)` 并在 `packages/bizsim-pack/src/lib/init.mjs` 的 `writeRunMd` 内通过 `startsAsBlockStructure(question)` / `assertStructuralClean` / `sectionBody` 校验 `--question` 与执行 `--inbox` 导入。trigger 为传入会被 Markdown 块语法吞掉或解析为结构头的 `--question`（或其它 `initRun` 前置失败参数），mechanism 为运行集标记写入早于参数内容合法性校验且无失败清理，symptom 为命令报错退出却在全新工作区残留 `runs/.bizsim.json` 与 `runs/.gitignore`。Adjacent boundary：正常合法参数的 `bsim init` 创建 `runs/.bizsim.json` 与 `case-*` 的行为、以及已存在 `runs/` 目录时的失败路径均不能误删已有 `runs/` 内容；可通过对空白工作区传入合法 `--question` vs 结构头 `--question` 后检查 `runs/` 是否存在证伪。

## 复现

```sh
tmp=$(mktemp -d)
printf "# Test BP\n\nBody.\n" > "$tmp/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace "$tmp" --bp "$tmp/bp.md" --type quick_review \
  --question "## Not a valid question"
# 退出码 2，但 ls -la "$tmp/runs" 已存在 .bizsim.json 与 .gitignore
```

## 本该红的检查

`tests/` 仅测试了合法 `bsim init` 或已初始化 `runs/` 目录的失败用例，未断言全新空工作区在 `--question` 被 `writeRunMd` 拒绝后不生成 `runs/.bizsim.json`。

## 修复编组

- 编组: solo
- 不并组: 属于 `bsim init` 失败回滚/延后落盘契约，与 ingest/tar/egress 无共享代码。

## 修好判据

- 永久回归: tests/cli/init-workspace.e2e.mjs :: init refuses structural --question without creating runs/ or .bizsim.json
- 边界保持绿色: 合法 `--question` 正常生成 `runs/.bizsim.json`、`runs/.gitignore` 与 `runs/case-*`；已存在 `runs/` 时的失败不误删已有运行集。

## 红绿证据

- 先红: `node --test --test-name-pattern="init refuses structural --question without creating runs/ or .bizsim.json" tests/cli/init-workspace.e2e.mjs` -> `AssertionError: clean workspace must have no leftover runs/ dir`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-447-init-failed-question-leaves-runs-marker`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -97,6 +97,4 @@
     const runsExisted = fs.existsSync(runs);
-    if (runsExisted) {
-      ensureRunsDir(workspace);
-      writeRunSetMarker(runs);
-    }
+    ensureRunsDir(workspace);
+    writeRunSetMarker(runs);
     const state = initRun({
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-init-atomicity-before-runs-marker/proposal.md`
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- `packages/bizsim-pack/src/lib/init.mjs`
- `tests/cli/init-workspace.e2e.mjs`

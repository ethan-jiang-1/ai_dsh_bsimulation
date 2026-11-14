---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-deployment-refusal-paths
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-056 RED then GREEN; carried BUG-062 RED/GREEN; pnpm test 1199, verify:fast PASS.
---

# BUG-056: bsim init 的 BP 不可读仍留下 run set

## 症状

`bsim init` 的 BP 存在且是文件、但不可读（`chmod 000`）时，命令 exit 2，却已经在
空 workspace 创建了 run set：

```text
status 2
stderr: bsim: EACCES: permission denied, open '.../bp.md'
ws entries [ 'runs' ]
runs [ '.bizsim.json', '.gitignore' ]
```

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` 在 `ensureRunsDir` /
`writeRunSetMarker` 之前只检查 BP `existsSync` + `isFile`（:39-40），没有检查可读性；
真正 `readFileSync` 发生在 `initRun`（`src/lib/init.mjs:120`），此时 run set 已创建。
`init-question-prestage` 只把 question 校验前移，没有覆盖 BP 可读性。

## 复现

```sh
base=$(mktemp -d); mkdir "$base/ws"; printf '# BP\n' > "$base/bp.md"; chmod 000 "$base/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace "$base/ws" --slug probe --bp "$base/bp.md" --type quick_review --question Q
# exit 2; "$base/ws/runs/.bizsim.json" and .gitignore exist
```

## 本该红的检查

`tests/cli/case-creation.e2e.mjs` 覆盖 missing/non-file BP，没有“存在但不可读”；
`init-question-prestage` 的 rejected-init 矩阵没有权限失败。

## 修好判据

- 永久回归: tests/cli/case-creation.e2e.mjs :: an unreadable BP leaves a fresh workspace without runs
- 在 `ensureRunsDir` 前读取/试验 BP（`fs.accessSync(R_OK)` 或读入 buffer），
  失败即拒绝；或把整个 init 写成 run set 的 staging+rename。
- 不改变正常 init。

## 红绿证据

- 先红: `node --test --test-name-pattern="an unreadable BP leaves a fresh workspace without runs" tests/cli/case-creation.e2e.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-056-init-bp-unreadable-leaves-run-set`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
index 4fac16c..20ae373 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -38,13 +38,6 @@ export const init = {
     // a run set (or a marker) in the user's project.
     const bpPath = path.resolve(requireText(flags, 'bp'));
     if (!fs.existsSync(bpPath) || !fs.statSync(bpPath).isFile()) throw new Error(`BP not found: ${bpPath}`);
-    // Readability is part of the precheck: the real read happens in initRun,
-    // after the run set would already exist.
-    try {
-      fs.accessSync(bpPath, fs.constants.R_OK);
-    } catch (error) {
-      throw new Error(`BP is not readable: ${bpPath} (${error.code ?? error.message})`);
-    }
     const runType = assertRunType(requireText(flags, 'type'));
     // The explicit flag, then the interface locale the cockpit recorded in the
     // workspace settings, then zh. The source is recorded in the run's check log.
```

## 修复关联

- fix: `2026-11-14-deployment-refusal-paths`（同域 bug 共享一个 fix change；本卡 源卡）。
- oracle：`openspec/specs/deployment/spec.md:603-614`（rejected init leaves workspace
  unchanged）。
- 落地: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `tests/cli/case-creation.e2e.mjs`

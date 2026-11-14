---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-deployment-refusal-paths
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-062 RED then GREEN; pnpm test 1199, verify:fast PASS.
---

# BUG-062: restore sidecar 的 original_basename 可逃出 runs

## 症状

`.archive/<case>.json` sidecar 的 `original_basename` 可带 `..`，restore 默认把
run bundle 移出 `<workspace>/runs`：

```text
sidecar original_basename: "../escaped"
restore exit 0
target: <workspace>/escaped
<workspace>/escaped/state.json exists
<workspace>/runs/case-x/state.json absent
```

`assertCaseRoot` 只拦 pack/home/DSH-owned roots，不要求 target 在 `runs/` 下。

## 根因

`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase`：

```js
const original = sidecar?.original_basename ?? ...;
const target = to ? path.resolve(to) : path.join(path.dirname(path.dirname(source)), original);
assertCaseRoot(target);
```

默认路径直接拼接 sidecar 字符串，没有 `path.basename`/runs 归属检查；sidecar 可被
编辑或损坏。

## 复现

```sh
bsim init --workspace <ws> --slug x ...
bsim archive <ws>/runs/case-x --yes
# 编辑 <ws>/runs/.archive/case-x__*.json: original_basename = "../escaped"
bsim restore <ws>/runs/.archive/case-x__*
# exit 0; <ws>/escaped/state.json exists
```

## 本该红的检查

`tests/cli/archive.e2e.mjs` 覆盖默认 basename 和 `--to` 边界，没有恶意/损坏
sidecar 的默认路径；`path.basename` 没有在 sidecar 读取处使用。

## 修好判据

- 永久回归: tests/cli/archive.e2e.mjs :: a sidecar basename cannot escape runs/
- 默认 target 使用 `path.basename(original)`，并检查 target 的 parent 是
  `<workspace>/runs`（或至少 inside 原 runs root）；显式 `--to` 仍走
  `assertCaseRoot` 的边界。
- 缺 sidecar 的 fallback 不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="a sidecar basename cannot escape runs/" tests/cli/archive.e2e.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-062-restore-sidecar-basename-escapes-runs`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/case-archive.mjs b/packages/bizsim-pack/src/lib/case-archive.mjs
index 602e8c6..7d40a29 100644
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -77,14 +77,8 @@ export function restoreCase(archivedDir, { to = null } = {}) {
       throw new Error(`invalid archive sidecar: ${error.message}`);
     }
   }
-  const runsRoot = path.dirname(path.dirname(source));
   const original = sidecar?.original_basename ?? path.basename(source).split('__')[0] ?? state.run_id;
-  // A sidecar is editable data: never let its string become a path. The
-  // default target is a leaf under the same runs root; an explicit --to keeps
-  // its boundary check.
-  const leaf = path.basename(String(original));
-  const safeLeaf = leaf === '' || leaf === '.' || leaf === '..' ? state.run_id : leaf;
-  const target = to ? path.resolve(to) : path.join(runsRoot, safeLeaf);
+  const target = to ? path.resolve(to) : path.join(path.dirname(path.dirname(source)), original);
   // Restore moves a whole run bundle; the same pack/home/DSH-owned boundary as
   // import and migrate-case applies before anything moves.
   assertCaseRoot(target);
```

## 修复关联

- fix: `2026-11-14-deployment-refusal-paths`（同域 bug 共享一个 fix change；本卡 carried）。
- oracle：run bundle 位于 `<workspace>/runs`；`assertCaseRoot` 已用于显式 target，
  sidecar 默认路径应同样受边界约束。
- 落地: `packages/bizsim-pack/src/lib/case-archive.mjs`, `tests/cli/archive.e2e.mjs`
